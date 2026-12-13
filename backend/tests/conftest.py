"""Test setup.

Integration tests need a PostgreSQL server where they may create databases:

    export TEST_DATABASE_URL=postgresql://postgres:password@localhost:5432/postgres
    pytest

A fresh database is created for the run, built with db/migrate.py, and
dropped at the end. Google and SMS are replaced by fakes, so no network calls
are made.
"""

from __future__ import annotations

import importlib.util
import os
import sys
import uuid
from pathlib import Path
from urllib.parse import parse_qs, urlencode, urlsplit

import psycopg
import pytest
from fastapi.testclient import TestClient
from psycopg.conninfo import make_conninfo

from app.auth.google import GoogleProfile
from app.config import Settings
from app.errors import LoginFailed
from app.main import create_app

DB_DIR = Path(__file__).resolve().parents[1] / "db"  # backend/db
WEB_REDIRECT = "https://need.test/auth/callback"
APP_REDIRECT = "need-partner://auth"


def _load_migrate():
    spec = importlib.util.spec_from_file_location("need_migrate", DB_DIR / "migrate.py")
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module  # needed by dataclasses inside migrate.py
    spec.loader.exec_module(module)
    return module


@pytest.fixture(scope="session")
def database_url():
    admin_url = os.environ.get("TEST_DATABASE_URL")
    if not admin_url:
        pytest.skip("set TEST_DATABASE_URL to run database tests")
    name = f"need_test_{uuid.uuid4().hex[:10]}"
    with psycopg.connect(admin_url, autocommit=True) as conn:
        conn.execute(f'CREATE DATABASE "{name}"')
    url = make_conninfo(admin_url, dbname=name)
    try:
        assert _load_migrate().main(["--database-url", url, "--seed"]) == 0
        yield url
    finally:
        with psycopg.connect(admin_url, autocommit=True) as conn:
            conn.execute(f'DROP DATABASE IF EXISTS "{name}" WITH (FORCE)')


@pytest.fixture
def db(database_url):
    """Direct connection for arranging and checking data. Auth tables start empty."""
    with psycopg.connect(database_url, autocommit=True, row_factory=psycopg.rows.dict_row) as conn:
        conn.execute("TRUNCATE users, oauth_logins, otp_codes CASCADE")
        yield conn


def make_settings(database_url: str, **overrides) -> Settings:
    values = dict(
        environment="test",
        database_url=database_url,
        google_client_id="test-client.apps.googleusercontent.com",
        google_client_secret="test-google-client-value",
        google_redirect_uri="https://testserver/v1/auth/google/callback",
        allowed_redirects={"customer_web": [WEB_REDIRECT], "partner_app": [APP_REDIRECT]},
        jwt_signing_key="test-signing-key-" + "x" * 32,
        hash_pepper="test-pepper-" + "y" * 32,
        cors_origins=["https://need.test"],
        offer_expiry_interval_seconds=0,  # tests call expire_offers themselves
    )
    values.update(overrides)
    return Settings(_env_file=None, **values)


@pytest.fixture
def settings(database_url):
    return make_settings(database_url)


class FakeGoogle:
    """Stands in for GoogleOAuthClient. Tests set `profile` or `fail_with`."""

    def __init__(self) -> None:
        self.profile = GoogleProfile(
            sub="google-sub-1",
            email="asha@gmail.com",
            email_verified=True,
            name="Asha Menon",
            picture="https://lh3.googleusercontent.com/a/asha",
        )
        self.fail_with: str | None = None
        self.requests: list[dict] = []   # each consent URL request
        self.exchanges: list[dict] = []  # each code exchange

    def authorization_url(self, *, state: str, nonce: str, code_challenge: str) -> str:
        self.requests.append({"state": state, "nonce": nonce, "code_challenge": code_challenge})
        query = urlencode({"state": state, "nonce": nonce, "code_challenge": code_challenge,
                           "code_challenge_method": "S256"})
        return f"https://accounts.google.com/o/oauth2/v2/auth?{query}"

    async def exchange_code(self, *, code: str, code_verifier: str) -> str:
        self.exchanges.append({"code": code, "code_verifier": code_verifier})
        if self.fail_with:
            raise LoginFailed(self.fail_with)
        return f"id-token-for-{code}"

    async def verify_id_token(self, id_token: str, *, nonce: str) -> GoogleProfile:
        assert nonce == self.requests[-1]["nonce"], "nonce must be the one sent to Google"
        return self.profile


class FakeSms:
    def __init__(self) -> None:
        self.sent: list[tuple[str, str]] = []

    async def send_otp(self, phone: str, code: str) -> None:
        self.sent.append((phone, code))

    @property
    def last_code(self) -> str:
        return self.sent[-1][1]


@pytest.fixture
def fake_google():
    return FakeGoogle()


@pytest.fixture
def fake_sms():
    return FakeSms()


@pytest.fixture
def make_client(fake_google, fake_sms):
    """Build a TestClient; pass settings or client=(ip, port) to vary the setup."""
    clients: list[TestClient] = []

    def factory(settings: Settings, **kwargs) -> TestClient:
        client = TestClient(
            create_app(settings, google=fake_google, sms=fake_sms), base_url="https://testserver", **kwargs
        )
        client.__enter__()
        clients.append(client)
        return client

    yield factory
    for client in clients:
        client.__exit__(None, None, None)


@pytest.fixture
def client(make_client, settings, db):
    return make_client(settings)


def query_of(url: str) -> dict[str, str]:
    return {k: v[0] for k, v in parse_qs(urlsplit(url).query).items()}


def google_redirect(client: TestClient, app: str = "partner_app", redirect: str = APP_REDIRECT) -> str:
    """Run /google/login and /google/callback; return where the browser is sent."""
    login = client.get("/v1/auth/google/login", params={"app": app, "redirect": redirect}, follow_redirects=False)
    assert login.status_code == 302, login.text
    state = query_of(login.headers["location"])["state"]
    callback = client.get(
        "/v1/auth/google/callback", params={"code": "google-auth-code", "state": state}, follow_redirects=False
    )
    assert callback.status_code == 302, callback.text
    return callback.headers["location"]


def sign_in_with_google(client: TestClient, app: str = "partner_app", redirect: str = APP_REDIRECT):
    location = google_redirect(client, app, redirect)
    code = query_of(location)["code"]
    return client.post("/v1/auth/exchange", json={"code": code})
