"""Unit tests for GoogleOAuthClient against a fake Google (no network, no database).

ID tokens are signed with RSA keys generated here and served from a fake
JWKS endpoint, so the real signature/issuer/audience/expiry/nonce checks run.
"""

from __future__ import annotations

import asyncio
import json
import time
from urllib.parse import parse_qs, urlsplit

import httpx
import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa

from app.auth.google import JWKS_URL, TOKEN_URL, GoogleOAuthClient
from app.errors import LoginFailed

CLIENT_ID = "test-client.apps.googleusercontent.com"
REDIRECT_URI = "https://api.need.test/v1/auth/google/callback"


def new_key():
    return rsa.generate_private_key(public_exponent=65537, key_size=2048)


def jwk(private_key, kid):
    public = json.loads(jwt.algorithms.RSAAlgorithm.to_jwk(private_key.public_key()))
    return public | {"kid": kid, "alg": "RS256", "use": "sig"}


class FakeGoogleServer:
    def __init__(self):
        self.keys = {"k1": new_key()}
        self.jwks_requests = 0
        self.token_requests: list[dict] = []
        self.token_status = 200
        self.id_token = "unset"

    def handler(self, request: httpx.Request) -> httpx.Response:
        if str(request.url) == JWKS_URL:
            self.jwks_requests += 1
            return httpx.Response(200, json={"keys": [jwk(k, kid) for kid, k in self.keys.items()]})
        if str(request.url) == TOKEN_URL:
            self.token_requests.append({k: v[0] for k, v in parse_qs(request.content.decode()).items()})
            if self.token_status != 200:
                return httpx.Response(self.token_status, json={"error": "invalid_grant"})
            return httpx.Response(200, json={"id_token": self.id_token, "access_token": "ya29.x"})
        return httpx.Response(404)


def make_token(key, kid="k1", **overrides):
    now = int(time.time())
    claims = {
        "iss": "https://accounts.google.com",
        "aud": CLIENT_ID,
        "sub": "1082345",
        "email": "asha@gmail.com",
        "email_verified": True,
        "name": "Asha Menon",
        "picture": "https://lh3.googleusercontent.com/a/asha",
        "nonce": "n-123",
        "iat": now,
        "exp": now + 3600,
    } | overrides
    claims = {k: v for k, v in claims.items() if v is not None}
    return jwt.encode(claims, key, algorithm="RS256", headers={"kid": kid})


@pytest.fixture
def google():
    server = FakeGoogleServer()
    http = httpx.AsyncClient(transport=httpx.MockTransport(server.handler))
    client = GoogleOAuthClient(
        client_id=CLIENT_ID, client_secret="test-google-client-value", redirect_uri=REDIRECT_URI, http=http
    )
    return client, server


def run(coro):
    return asyncio.run(coro)


def test_authorization_url_has_required_params(google):
    client, _ = google
    url = client.authorization_url(state="s", nonce="n", code_challenge="c")
    params = {k: v[0] for k, v in parse_qs(urlsplit(url).query).items()}
    assert url.startswith("https://accounts.google.com/o/oauth2/v2/auth?")
    assert params == {
        "client_id": CLIENT_ID,
        "redirect_uri": REDIRECT_URI,
        "response_type": "code",
        "scope": "openid email profile",
        "state": "s",
        "nonce": "n",
        "code_challenge": "c",
        "code_challenge_method": "S256",
        "access_type": "online",
        "prompt": "select_account",
    }


def test_exchange_code_sends_pkce_verifier(google):
    client, server = google
    server.id_token = "the-id-token"
    assert run(client.exchange_code(code="auth-code", code_verifier="verifier-xyz")) == "the-id-token"
    sent = server.token_requests[-1]
    assert sent["code"] == "auth-code" and sent["code_verifier"] == "verifier-xyz"
    assert sent["grant_type"] == "authorization_code" and sent["redirect_uri"] == REDIRECT_URI


def test_exchange_code_failure(google):
    client, server = google
    server.token_status = 400
    with pytest.raises(LoginFailed) as exc:
        run(client.exchange_code(code="used-code", code_verifier="v"))
    assert exc.value.code == "google_exchange_failed"


def test_valid_id_token(google):
    client, server = google
    profile = run(client.verify_id_token(make_token(server.keys["k1"]), nonce="n-123"))
    assert profile.sub == "1082345"
    assert profile.email == "asha@gmail.com" and profile.email_verified is True
    assert profile.name == "Asha Menon"


def test_issuer_without_https_is_accepted(google):
    client, server = google
    token = make_token(server.keys["k1"], iss="accounts.google.com")
    assert run(client.verify_id_token(token, nonce="n-123")).sub == "1082345"


@pytest.mark.parametrize(
    "overrides",
    [
        {"aud": "someone-else.apps.googleusercontent.com"},
        {"iss": "https://evil.example"},
        {"nonce": "other-nonce"},
        {"nonce": None},
        {"exp": int(time.time()) - 3600, "iat": int(time.time()) - 7200},
        {"sub": None},
    ],
    ids=["wrong-audience", "wrong-issuer", "wrong-nonce", "no-nonce", "expired", "no-sub"],
)
def test_invalid_id_tokens_are_rejected(google, overrides):
    client, server = google
    with pytest.raises(LoginFailed) as exc:
        run(client.verify_id_token(make_token(server.keys["k1"], **overrides), nonce="n-123"))
    assert exc.value.code == "invalid_id_token"


def test_token_signed_by_another_key_is_rejected(google):
    client, _ = google
    forged = make_token(new_key(), kid="k1")
    with pytest.raises(LoginFailed):
        run(client.verify_id_token(forged, nonce="n-123"))


def test_unsigned_token_is_rejected(google):
    client, _ = google
    unsigned = jwt.encode({"sub": "x", "aud": CLIENT_ID, "nonce": "n-123"}, None, algorithm="none")
    with pytest.raises(LoginFailed):
        run(client.verify_id_token(unsigned, nonce="n-123"))


def test_keys_are_cached_and_refreshed_on_rotation(google):
    client, server = google

    async def scenario():
        await client.verify_id_token(make_token(server.keys["k1"]), nonce="n-123")
        await client.verify_id_token(make_token(server.keys["k1"]), nonce="n-123")
        assert server.jwks_requests == 1  # cached

        server.keys["k2"] = new_key()      # Google rotates keys
        await client.verify_id_token(make_token(server.keys["k2"], kid="k2"), nonce="n-123")
        assert server.jwks_requests == 2   # refetched once for the unknown key id

    run(scenario())
