"""Application settings, read from environment variables (or a local .env file)."""

from __future__ import annotations

from enum import StrEnum
from typing import Literal

from pydantic import Field, SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

API_PREFIX = "/v1"


class ClientApp(StrEnum):
    """The app a user signs in from. Stored on oauth_logins and auth_sessions."""

    customer_web = "customer_web"
    customer_app = "customer_app"
    partner_app = "partner_app"
    admin_web = "admin_web"


# Browser apps receive the refresh token as an httpOnly cookie instead of in
# the response body, so page scripts can never read it.
WEB_APPS = frozenset({ClientApp.customer_web, ClientApp.admin_web})

# City used when a request doesn't name one (the only live city for now).
DEFAULT_CITY = "kozhikode"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    environment: Literal["development", "test", "production"] = "development"
    database_url: str

    # Google OAuth client (Google Cloud console > APIs & Services > Credentials,
    # type "Web application"). google_redirect_uri must be listed there as an
    # authorised redirect URI and point at this API's /v1/auth/google/callback.
    google_client_id: str
    google_client_secret: SecretStr
    google_redirect_uri: str

    # Where each app may be sent back to after Google sign-in. Exact matches only.
    # Env var example (JSON):
    #   ALLOWED_REDIRECTS={"customer_web": ["http://localhost:5173/auth/callback"],
    #                      "partner_app": ["need-partner://auth"]}
    allowed_redirects: dict[ClientApp, list[str]] = Field(default_factory=dict)

    # Keys used by this API. Long random strings; never commit them.
    jwt_signing_key: SecretStr = Field(min_length=32)   # signs access tokens (HS256)
    hash_pepper: SecretStr = Field(min_length=32)       # HMAC key for OTP hashes

    access_token_ttl_seconds: int = 15 * 60
    refresh_token_ttl_days: int = 30          # sliding: renewed on every refresh
    oauth_login_ttl_seconds: int = 10 * 60    # time allowed to finish at Google
    exchange_code_ttl_seconds: int = 60       # one-time code handed to the app

    otp_length: int = Field(default=4, ge=4, le=8)
    otp_ttl_seconds: int = 5 * 60
    otp_max_attempts: int = 5
    otp_resend_cooldown_seconds: int = 30
    otp_max_per_phone_per_hour: int = 5
    otp_max_per_ip_per_hour: int = 20

    # "console" logs the code instead of sending an SMS (development only).
    sms_provider: Literal["console"] = "console"
    # Testing only: every sign-in code is this value (e.g. "1234") instead of a random
    # one, so you can sign in on a phone without reading the server log.
    # Not allowed in production.
    dev_otp_code: str | None = Field(default=None, pattern=r"^\d{4,8}$")

    # Browser origins allowed to call the API with cookies (the customer web app).
    # Env var example (JSON): CORS_ORIGINS=["http://localhost:5173"]
    cors_origins: list[str] = Field(default_factory=list)

    # How often the API declines bookings a partner did not answer in time (0 = never; tests).
    offer_expiry_interval_seconds: int = Field(default=60, ge=0)

    refresh_cookie_name: str = "need_refresh"
    cookie_secure: bool = True               # set false only for http://localhost
    cookie_domain: str | None = None

    @model_validator(mode="after")
    def _production_guards(self) -> Settings:
        if self.dev_otp_code is not None and len(self.dev_otp_code) != self.otp_length:
            raise ValueError(f"dev_otp_code must have {self.otp_length} digits")
        if self.environment == "production":
            if self.dev_otp_code is not None:
                raise ValueError("dev_otp_code cannot be used in production")
            if self.sms_provider == "console":
                raise ValueError("sms_provider 'console' cannot be used in production")
            if not self.cookie_secure:
                raise ValueError("cookie_secure must be true in production")
        return self
