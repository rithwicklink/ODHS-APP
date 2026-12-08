"""Random codes, hashing and the API's own access tokens."""

from __future__ import annotations

import base64
import hashlib
import hmac
import secrets
import uuid
from datetime import UTC, datetime, timedelta

import jwt

ACCESS_TOKEN_ALGORITHM = "HS256"
ACCESS_TOKEN_AUDIENCE = "need-api"


def random_urlsafe(nbytes: int = 32) -> str:
    """Unguessable URL-safe string (state, exchange code, refresh token, ...)."""
    return secrets.token_urlsafe(nbytes)


def sha256_hex(value: str) -> str:
    """Hash for long random values we look up later (state, codes, refresh tokens).

    These values have 256 bits of entropy, so a plain SHA-256 is enough: a
    leaked hash cannot be reversed.
    """
    return hashlib.sha256(value.encode()).hexdigest()


def hmac_hex(key: str, value: str) -> str:
    """Keyed hash for short values such as 4-digit OTPs. Without the key, a
    leaked hash cannot be brute-forced offline."""
    return hmac.new(key.encode(), value.encode(), hashlib.sha256).hexdigest()


def constant_time_equals(a: str, b: str) -> bool:
    return hmac.compare_digest(a.encode(), b.encode())


def numeric_code(length: int) -> str:
    return f"{secrets.randbelow(10**length):0{length}d}"


def pkce_pair() -> tuple[str, str]:
    """Return (code_verifier, code_challenge) for PKCE with S256 (RFC 7636)."""
    verifier = secrets.token_urlsafe(64)  # 86 characters, within the 43-128 allowed
    digest = hashlib.sha256(verifier.encode("ascii")).digest()
    challenge = base64.urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")
    return verifier, challenge


def create_access_token(
    *, user_id: uuid.UUID, session_id: uuid.UUID, client_app: str, signing_key: str, ttl_seconds: int
) -> str:
    now = datetime.now(UTC)
    claims = {
        "sub": str(user_id),
        "sid": str(session_id),
        "app": client_app,
        "aud": ACCESS_TOKEN_AUDIENCE,
        "iat": now,
        "exp": now + timedelta(seconds=ttl_seconds),
    }
    return jwt.encode(claims, signing_key, algorithm=ACCESS_TOKEN_ALGORITHM)


def decode_access_token(token: str, *, signing_key: str) -> dict:
    """Return the claims of a valid access token; raises jwt.PyJWTError otherwise."""
    return jwt.decode(
        token,
        signing_key,
        algorithms=[ACCESS_TOKEN_ALGORITHM],
        audience=ACCESS_TOKEN_AUDIENCE,
        options={"require": ["sub", "sid", "exp"]},
    )
