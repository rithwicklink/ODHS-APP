"""Google OAuth 2.0 / OpenID Connect: build the consent URL, exchange the
authorization code, and verify the ID token Google returns."""

from __future__ import annotations

import time
from dataclasses import dataclass
from urllib.parse import urlencode

import httpx
import jwt

from app.errors import LoginFailed

AUTHORIZE_URL = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN_URL = "https://oauth2.googleapis.com/token"
JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs"
ISSUERS = ("https://accounts.google.com", "accounts.google.com")
JWKS_CACHE_SECONDS = 3600


@dataclass(frozen=True)
class GoogleProfile:
    sub: str
    email: str | None
    email_verified: bool
    name: str | None
    picture: str | None


class GoogleOAuthClient:
    def __init__(
        self,
        *,
        client_id: str,
        client_secret: str,
        redirect_uri: str,
        http: httpx.AsyncClient,
    ) -> None:
        self.client_id = client_id
        self._client_secret = client_secret
        self.redirect_uri = redirect_uri
        self._http = http
        self._jwks: jwt.PyJWKSet | None = None
        self._jwks_fetched_at = 0.0

    def authorization_url(self, *, state: str, nonce: str, code_challenge: str) -> str:
        params = {
            "client_id": self.client_id,
            "redirect_uri": self.redirect_uri,
            "response_type": "code",
            "scope": "openid email profile",
            "state": state,
            "nonce": nonce,
            "code_challenge": code_challenge,
            "code_challenge_method": "S256",
            "access_type": "online",
            "prompt": "select_account",
        }
        return f"{AUTHORIZE_URL}?{urlencode(params)}"

    async def exchange_code(self, *, code: str, code_verifier: str) -> str:
        """Swap the authorization code for tokens; return the ID token."""
        try:
            response = await self._http.post(
                TOKEN_URL,
                data={
                    "code": code,
                    "client_id": self.client_id,
                    "client_secret": self._client_secret,
                    "redirect_uri": self.redirect_uri,
                    "grant_type": "authorization_code",
                    "code_verifier": code_verifier,
                },
                headers={"Accept": "application/json"},
            )
        except httpx.HTTPError:
            raise LoginFailed("google_unavailable") from None
        if response.status_code != 200:
            # 400 invalid_grant: code expired, already used, or PKCE mismatch
            raise LoginFailed("google_exchange_failed")
        id_token = response.json().get("id_token")
        if not id_token:
            raise LoginFailed("google_exchange_failed")
        return id_token

    async def verify_id_token(self, id_token: str, *, nonce: str) -> GoogleProfile:
        """Check signature, issuer, audience, expiry and nonce; return the profile."""
        try:
            kid = jwt.get_unverified_header(id_token).get("kid")
            key = await self._signing_key(kid)
            claims = jwt.decode(
                id_token,
                key=key,
                algorithms=["RS256"],
                audience=self.client_id,
                issuer=ISSUERS,
                options={"require": ["sub", "iss", "aud", "exp", "iat"]},
                leeway=60,
            )
        except (jwt.PyJWTError, KeyError):
            raise LoginFailed("invalid_id_token") from None
        if claims.get("nonce") != nonce:
            raise LoginFailed("invalid_id_token")
        return GoogleProfile(
            sub=claims["sub"],
            email=claims.get("email"),
            email_verified=claims.get("email_verified") is True,
            name=claims.get("name"),
            picture=claims.get("picture"),
        )

    async def _signing_key(self, kid: str | None) -> jwt.PyJWK:
        if kid is None:
            raise KeyError("missing kid")
        stale = time.monotonic() - self._jwks_fetched_at > JWKS_CACHE_SECONDS
        if self._jwks is None or stale:
            await self._refresh_jwks()
        assert self._jwks is not None
        try:
            return self._jwks[kid]
        except KeyError:
            # Google rotated its keys since the last fetch: refresh once and retry
            await self._refresh_jwks()
            return self._jwks[kid]

    async def _refresh_jwks(self) -> None:
        try:
            response = await self._http.get(JWKS_URL)
            response.raise_for_status()
        except httpx.HTTPError:
            raise LoginFailed("google_unavailable") from None
        self._jwks = jwt.PyJWKSet.from_dict(response.json())
        self._jwks_fetched_at = time.monotonic()
