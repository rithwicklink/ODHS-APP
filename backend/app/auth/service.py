"""Sign-in logic: Google OAuth (Authorization Code + PKCE), phone OTP, and the
API's own sessions (short-lived access token + rotating refresh token).

Tables used (see db/migrations): users, oauth_accounts, oauth_logins,
otp_codes, auth_sessions, partners (only to report has_partner).
"""

from __future__ import annotations

import ipaddress
import uuid
from dataclasses import dataclass
from typing import Any
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from psycopg import AsyncConnection
from psycopg.errors import UniqueViolation

from app import security
from app.auth.google import GoogleOAuthClient, GoogleProfile
from app.auth.sms import SmsSender
from app.config import ClientApp, Settings
from app.errors import ApiError, LoginFailed

# Google's own error values passed through to the app; anything else becomes 'google_error'.
_GOOGLE_ERRORS = {"access_denied", "temporarily_unavailable", "server_error"}


@dataclass(frozen=True)
class Session:
    session_id: uuid.UUID
    user_id: uuid.UUID
    client_app: ClientApp
    refresh_token: str


@dataclass(frozen=True)
class SignIn:
    session: Session
    user: dict[str, Any]
    is_new_user: bool


def parse_ip(host: str | None) -> ipaddress.IPv4Address | ipaddress.IPv6Address | None:
    try:
        return ipaddress.ip_address(host) if host else None
    except ValueError:
        return None


def with_query_param(url: str, key: str, value: str) -> str:
    """Append ?key=value to a web URL or app deep link, keeping existing params."""
    parts = urlsplit(url)
    query = [(k, v) for k, v in parse_qsl(parts.query, keep_blank_values=True) if k not in {"code", "error"}]
    query.append((key, value))
    return urlunsplit(parts._replace(query=urlencode(query)))


# --- sessions -------------------------------------------------------------------


async def create_session(
    conn: AsyncConnection,
    settings: Settings,
    *,
    user_id: uuid.UUID,
    login_method: str,
    client_app: ClientApp,
    user_agent: str | None,
    ip: str | None,
) -> Session:
    refresh_token = security.random_urlsafe(32)
    row = await (
        await conn.execute(
            """
            INSERT INTO auth_sessions
                   (user_id, login_method, client_app, refresh_token_hash, user_agent, ip_address, expires_at)
            VALUES (%s, %s, %s, %s, %s, %s, now() + make_interval(days => %s))
            RETURNING id
            """,
            (
                user_id,
                login_method,
                client_app.value,
                security.sha256_hex(refresh_token),
                (user_agent or "")[:500] or None,
                parse_ip(ip),
                settings.refresh_token_ttl_days,
            ),
        )
    ).fetchone()
    await conn.execute("UPDATE users SET last_login_at = now() WHERE id = %s", (user_id,))
    return Session(row["id"], user_id, client_app, refresh_token)


async def load_user(conn: AsyncConnection, user_id: uuid.UUID) -> dict[str, Any]:
    row = await (
        await conn.execute(
            """
            SELECT u.id, u.full_name, u.email::text AS email, u.phone::text AS phone, u.avatar_url,
                   u.gender::text AS gender,
                   u.phone_verified_at IS NOT NULL AS phone_verified,
                   u.phone_verified_at IS NULL AS needs_phone,
                   -- the customer setup screen: name, phone (verified or not) and an address
                   (u.full_name IS NULL OR u.phone IS NULL
                    OR NOT EXISTS (SELECT 1 FROM addresses a WHERE a.user_id = u.id)) AS needs_onboarding,
                   u.is_blocked,
                   EXISTS (SELECT 1 FROM partners p WHERE p.owner_user_id = u.id) AS has_partner
              FROM users u
             WHERE u.id = %s
            """,
            (user_id,),
        )
    ).fetchone()
    if row is None:
        raise ApiError(401, "account_not_found", "This account no longer exists")
    return row


def access_token_for(settings: Settings, session: Session) -> str:
    return security.create_access_token(
        user_id=session.user_id,
        session_id=session.session_id,
        client_app=session.client_app.value,
        signing_key=settings.jwt_signing_key.get_secret_value(),
        ttl_seconds=settings.access_token_ttl_seconds,
    )


async def refresh_session(conn: AsyncConnection, settings: Settings, refresh_token: str) -> Session:
    """Rotate the refresh token: the old one stops working immediately."""
    new_token = security.random_urlsafe(32)
    row = await (
        await conn.execute(
            """
            UPDATE auth_sessions s
               SET refresh_token_hash = %(new)s,
                   last_used_at       = now(),
                   expires_at         = now() + make_interval(days => %(days)s)
              FROM users u
             WHERE s.refresh_token_hash = %(old)s
               AND s.revoked_at IS NULL
               AND s.expires_at > now()
               AND u.id = s.user_id
               AND NOT u.is_blocked
            RETURNING s.id, s.user_id, s.client_app
            """,
            {
                "new": security.sha256_hex(new_token),
                "old": security.sha256_hex(refresh_token),
                "days": settings.refresh_token_ttl_days,
            },
        )
    ).fetchone()
    if row is None:
        raise ApiError(401, "invalid_refresh_token", "Session expired. Please sign in again.")
    return Session(row["id"], row["user_id"], ClientApp(row["client_app"]), new_token)


async def revoke_session(conn: AsyncConnection, refresh_token: str) -> None:
    await conn.execute(
        "UPDATE auth_sessions SET revoked_at = now() WHERE refresh_token_hash = %s AND revoked_at IS NULL",
        (security.sha256_hex(refresh_token),),
    )


# --- Google ---------------------------------------------------------------------


async def start_google_login(
    conn: AsyncConnection,
    settings: Settings,
    google: GoogleOAuthClient,
    *,
    client_app: ClientApp,
    redirect: str,
    ip: str | None,
) -> tuple[str, str]:
    """Record the attempt and return (Google consent URL, state)."""
    if redirect not in settings.allowed_redirects.get(client_app, []):
        raise ApiError(400, "invalid_redirect", "This redirect address is not allowed for this app")

    state = security.random_urlsafe(32)
    nonce = security.random_urlsafe(32)
    code_verifier, code_challenge = security.pkce_pair()
    await conn.execute(
        """
        INSERT INTO oauth_logins
               (provider, state_hash, code_verifier, nonce, client_app, redirect_after, ip_address, expires_at)
        VALUES ('google', %s, %s, %s, %s, %s, %s, now() + make_interval(secs => %s))
        """,
        (
            security.sha256_hex(state),
            code_verifier,
            nonce,
            client_app.value,
            redirect,
            parse_ip(ip),
            settings.oauth_login_ttl_seconds,
        ),
    )
    return google.authorization_url(state=state, nonce=nonce, code_challenge=code_challenge), state


async def complete_google_login(
    conn: AsyncConnection,
    settings: Settings,
    google: GoogleOAuthClient,
    *,
    state: str,
    code: str | None,
    error: str | None,
    browser_state: str | None,
) -> str:
    """Handle Google's redirect. Returns the URL to send the browser to: the
    app's redirect address with ?code= on success or ?error= on failure."""
    async with conn.transaction():
        login = await (
            await conn.execute(
                """
                SELECT id, code_verifier, nonce, redirect_after, callback_at, expires_at <= now() AS expired
                  FROM oauth_logins
                 WHERE state_hash = %s AND provider = 'google'
                   FOR UPDATE
                """,
                (security.sha256_hex(state),),
            )
        ).fetchone()
        if login is None or login["callback_at"] is not None:
            # Unknown or already-used state: there is no trusted address to return to.
            raise ApiError(400, "invalid_state", "This sign-in link is invalid or was already used. Please try again.")

        try:
            if login["expired"]:
                raise LoginFailed("login_expired")
            # The state must come back to the same browser that started the
            # sign-in (cookie set by /auth/google/login). Blocks login CSRF.
            if browser_state is None or not security.constant_time_equals(browser_state, state):
                raise LoginFailed("state_mismatch")
            if error:
                raise LoginFailed(error if error in _GOOGLE_ERRORS else "google_error")
            if not code:
                raise LoginFailed("missing_code")

            id_token = await google.exchange_code(code=code, code_verifier=login["code_verifier"])
            profile = await google.verify_id_token(id_token, nonce=login["nonce"])
            async with conn.transaction():  # savepoint: undo partial user writes on failure
                user_id, is_new_user = await _find_or_create_google_user(conn, profile)
        except LoginFailed as failure:
            await conn.execute(
                "UPDATE oauth_logins SET callback_at = now(), error = %s WHERE id = %s",
                (failure.code, login["id"]),
            )
            return with_query_param(login["redirect_after"], "error", failure.code)

        exchange_code = security.random_urlsafe(32)
        await conn.execute(
            """
            UPDATE oauth_logins
               SET callback_at         = now(),
                   user_id             = %s,
                   is_new_user         = %s,
                   exchange_code_hash  = %s,
                   exchange_expires_at = now() + make_interval(secs => %s)
             WHERE id = %s
            """,
            (user_id, is_new_user, security.sha256_hex(exchange_code), settings.exchange_code_ttl_seconds, login["id"]),
        )
        return with_query_param(login["redirect_after"], "code", exchange_code)


async def _find_or_create_google_user(conn: AsyncConnection, profile: GoogleProfile) -> tuple[uuid.UUID, bool]:
    """Return (user_id, is_new_user) for a verified Google profile.

    1. Google account already linked -> that user.
    2. A user with the same *verified* email exists -> link Google to them.
    3. Otherwise create a new user.
    """
    if not profile.email or not profile.email_verified:
        raise LoginFailed("email_not_verified")

    linked = await (
        await conn.execute(
            """
            SELECT u.id, u.is_blocked
              FROM oauth_accounts oa JOIN users u ON u.id = oa.user_id
             WHERE oa.provider = 'google' AND oa.provider_user_id = %s
            """,
            (profile.sub,),
        )
    ).fetchone()

    try:
        if linked:
            if linked["is_blocked"]:
                raise LoginFailed("account_blocked")
            await conn.execute(
                """
                UPDATE oauth_accounts
                   SET email = %s, email_verified = true, display_name = %s, avatar_url = %s, last_login_at = now()
                 WHERE provider = 'google' AND provider_user_id = %s
                """,
                (profile.email, profile.name, profile.picture, profile.sub),
            )
            await _fill_profile_gaps(conn, linked["id"], profile)
            return linked["id"], False

        by_email = await (
            await conn.execute(
                "SELECT id, is_blocked, email_verified_at IS NOT NULL AS verified FROM users WHERE email = %s",
                (profile.email,),
            )
        ).fetchone()
        if by_email:
            # Only link when we verified this email ourselves earlier. An email
            # typed into a profile but never verified must not hand the account
            # to whoever owns that Google account.
            if not by_email["verified"]:
                raise LoginFailed("account_conflict")
            if by_email["is_blocked"]:
                raise LoginFailed("account_blocked")
            await _link_google(conn, by_email["id"], profile)
            await _fill_profile_gaps(conn, by_email["id"], profile)
            return by_email["id"], False

        user = await (
            await conn.execute(
                """
                INSERT INTO users (email, email_verified_at, full_name, avatar_url)
                VALUES (%s, now(), %s, %s)
                RETURNING id
                """,
                (profile.email, _clean_name(profile.name), profile.picture),
            )
        ).fetchone()
        await _link_google(conn, user["id"], profile)
        return user["id"], True
    except UniqueViolation:
        # Concurrent first sign-in, or this user already has a different Google account linked
        raise LoginFailed("account_conflict") from None


async def _link_google(conn: AsyncConnection, user_id: uuid.UUID, profile: GoogleProfile) -> None:
    await conn.execute(
        """
        INSERT INTO oauth_accounts (user_id, provider, provider_user_id, email, email_verified, display_name, avatar_url)
        VALUES (%s, 'google', %s, %s, true, %s, %s)
        """,
        (user_id, profile.sub, profile.email, profile.name, profile.picture),
    )


async def _fill_profile_gaps(conn: AsyncConnection, user_id: uuid.UUID, profile: GoogleProfile) -> None:
    """Use Google's name and photo only where the user has not set their own."""
    await conn.execute(
        """
        UPDATE users
           SET full_name  = COALESCE(full_name, %s),
               avatar_url = COALESCE(avatar_url, %s)
         WHERE id = %s
        """,
        (_clean_name(profile.name), profile.picture, user_id),
    )


def _clean_name(name: str | None) -> str | None:
    return name.strip() or None if name else None


async def redeem_exchange_code(
    conn: AsyncConnection, settings: Settings, *, code: str, user_agent: str | None, ip: str | None
) -> SignIn:
    async with conn.transaction():
        login = await (
            await conn.execute(
                """
                UPDATE oauth_logins
                   SET exchanged_at = now()
                 WHERE exchange_code_hash = %s
                   AND exchanged_at IS NULL
                   AND exchange_expires_at > now()
                RETURNING user_id, is_new_user, client_app
                """,
                (security.sha256_hex(code),),
            )
        ).fetchone()
        if login is None:
            raise ApiError(400, "invalid_code", "This sign-in has expired. Please sign in with Google again.")
        user = await load_user(conn, login["user_id"])
        if user["is_blocked"]:
            raise ApiError(403, "account_blocked", "This account has been blocked. Contact support.")
        session = await create_session(
            conn,
            settings,
            user_id=login["user_id"],
            login_method="google",
            client_app=ClientApp(login["client_app"]),
            user_agent=user_agent,
            ip=ip,
        )
    return SignIn(session, user, login["is_new_user"])


# --- phone OTP ------------------------------------------------------------------


def _otp_hash(settings: Settings, phone: str, purpose: str, code: str) -> str:
    # Bound to phone and purpose, so a hash is useless anywhere else.
    return security.hmac_hex(settings.hash_pepper.get_secret_value(), f"{phone}:{purpose}:{code}")


async def send_login_otp(
    conn: AsyncConnection, settings: Settings, sms: SmsSender, *, phone: str, ip: str | None
) -> None:
    await send_otp(conn, settings, sms, phone=phone, purpose="login", ip=ip)


async def send_otp(
    conn: AsyncConnection, settings: Settings, sms: SmsSender, *, phone: str, purpose: str, ip: str | None
) -> None:
    """Send a code for `purpose` ('login' or 'verify_phone'). Limits count every purpose."""
    ip_addr = parse_ip(ip)
    async with conn.transaction():
        # One send at a time per phone, so concurrent requests can't slip past the limits.
        await conn.execute("SELECT pg_advisory_xact_lock(hashtext('otp:' || %s))", (phone,))
        stats = await (
            await conn.execute(
                """
                SELECT count(*) FILTER (WHERE phone = %(phone)s)                             AS phone_hour,
                       count(*) FILTER (WHERE %(ip)s::inet IS NOT NULL AND ip_address = %(ip)s) AS ip_hour,
                       extract(epoch FROM now() - max(created_at) FILTER (WHERE phone = %(phone)s)) AS since_last
                  FROM otp_codes
                 WHERE created_at > now() - interval '1 hour'
                   AND (phone = %(phone)s OR ip_address = %(ip)s)
                """,
                {"phone": phone, "ip": ip_addr},
            )
        ).fetchone()

        since_last = stats["since_last"]
        if since_last is not None and since_last < settings.otp_resend_cooldown_seconds:
            wait = int(settings.otp_resend_cooldown_seconds - float(since_last)) + 1
            raise ApiError(
                429, "otp_cooldown", f"Please wait {wait} seconds before requesting another code",
                headers={"Retry-After": str(wait)}, retry_after=wait,
            )
        if stats["phone_hour"] >= settings.otp_max_per_phone_per_hour or stats["ip_hour"] >= settings.otp_max_per_ip_per_hour:
            raise ApiError(
                429, "otp_rate_limited", "Too many codes requested. Please try again later.",
                headers={"Retry-After": "3600"}, retry_after=3600,
            )

        # Only the newest code is valid
        await conn.execute(
            "UPDATE otp_codes SET consumed_at = now() WHERE phone = %s AND purpose = %s AND consumed_at IS NULL",
            (phone, purpose),
        )
        # dev_otp_code: fixed code for testing (refused in production, see config.py)
        code = settings.dev_otp_code or security.numeric_code(settings.otp_length)
        await conn.execute(
            """
            INSERT INTO otp_codes (phone, purpose, code_hash, expires_at, ip_address)
            VALUES (%s, %s, %s, now() + make_interval(secs => %s), %s)
            """,
            (phone, purpose, _otp_hash(settings, phone, purpose, code), settings.otp_ttl_seconds, ip_addr),
        )

    try:
        await sms.send_otp(phone, code)
    except Exception:
        raise ApiError(502, "sms_failed", "Could not send the code. Please try again.") from None


async def verify_login_otp(
    conn: AsyncConnection,
    settings: Settings,
    *,
    phone: str,
    code: str,
    client_app: ClientApp,
    user_agent: str | None,
    ip: str | None,
) -> SignIn:
    result: SignIn | None = None

    async with conn.transaction():
        failure = await consume_otp(conn, settings, phone=phone, purpose="login", code=code)
        if failure is None:
            result = await _sign_in_by_phone(conn, settings, phone, client_app, user_agent, ip)

    # Raised after the transaction so the attempt counter is saved
    if failure:
        raise failure
    assert result is not None
    return result


async def consume_otp(
    conn: AsyncConnection, settings: Settings, *, phone: str, purpose: str, code: str
) -> ApiError | None:
    """Check `code` against the newest code for phone + purpose, inside the caller's
    transaction. Returns None (and uses up the code) on success, or the error to
    raise once the transaction has been committed (so wrong attempts are counted)."""
    otp = await (
        await conn.execute(
            """
            SELECT id, code_hash, attempts, expires_at <= now() AS expired
              FROM otp_codes
             WHERE phone = %s AND purpose = %s AND consumed_at IS NULL
             ORDER BY created_at DESC
             LIMIT 1
               FOR UPDATE
            """,
            (phone, purpose),
        )
    ).fetchone()

    if otp is None or otp["expired"]:
        return ApiError(400, "otp_expired", "This code has expired. Please request a new one.")
    if otp["attempts"] >= settings.otp_max_attempts:
        return ApiError(429, "otp_too_many_attempts", "Too many wrong attempts. Please request a new code.")
    if not security.constant_time_equals(otp["code_hash"], _otp_hash(settings, phone, purpose, code)):
        attempts = otp["attempts"] + 1
        await conn.execute("UPDATE otp_codes SET attempts = %s WHERE id = %s", (attempts, otp["id"]))
        return ApiError(400, "otp_invalid", "Incorrect code", attempts_left=settings.otp_max_attempts - attempts)
    await conn.execute("UPDATE otp_codes SET consumed_at = now() WHERE id = %s", (otp["id"],))
    return None


async def release_unverified_phone(conn: AsyncConnection, user_id: uuid.UUID) -> None:
    """Remove an unverified number from an account (it will be asked for again at setup)."""
    await conn.execute(
        "UPDATE users SET phone = NULL WHERE id = %s AND phone_verified_at IS NULL AND email IS NOT NULL", (user_id,)
    )


async def _sign_in_by_phone(
    conn: AsyncConnection,
    settings: Settings,
    phone: str,
    client_app: ClientApp,
    user_agent: str | None,
    ip: str | None,
) -> SignIn:
    existing = await (
        await conn.execute(
            "SELECT id, is_blocked, phone_verified_at IS NOT NULL AS verified FROM users WHERE phone = %s FOR UPDATE",
            (phone,),
        )
    ).fetchone()
    if existing and not existing["verified"]:
        # Someone typed this number into their profile without proving it. The
        # person signing in has just proved it with the SMS code, so the number
        # is theirs: take it off the other account and sign in as a new user.
        await release_unverified_phone(conn, existing["id"])
        existing = None
    if existing:
        if existing["is_blocked"]:
            raise ApiError(403, "account_blocked", "This account has been blocked. Contact support.")
        user_id, is_new_user = existing["id"], False
        await conn.execute(
            "UPDATE users SET phone_verified_at = COALESCE(phone_verified_at, now()) WHERE id = %s", (user_id,)
        )
    else:
        row = await (
            await conn.execute(
                "INSERT INTO users (phone, phone_verified_at) VALUES (%s, now()) RETURNING id", (phone,)
            )
        ).fetchone()
        user_id, is_new_user = row["id"], True

    session = await create_session(
        conn, settings, user_id=user_id, login_method="phone_otp", client_app=client_app, user_agent=user_agent, ip=ip
    )
    return SignIn(session, await load_user(conn, user_id), is_new_user)
