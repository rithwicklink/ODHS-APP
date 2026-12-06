"""/v1/auth endpoints."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Body, Depends, Query, Request, Response, status
from fastapi.responses import RedirectResponse
from psycopg import AsyncConnection

from app.auth import service
from app.auth.google import GoogleOAuthClient
from app.auth.schemas import (
    AuthResponse,
    ExchangeRequest,
    OtpSendRequest,
    OtpSentResponse,
    OtpVerifyRequest,
    RefreshRequest,
    TokenPair,
    UserOut,
)
from app.auth.sms import SmsSender
from app.config import API_PREFIX, WEB_APPS, ClientApp, Settings
from app.db import get_conn
from app.errors import ApiError

router = APIRouter(prefix="/auth", tags=["auth"])

STATE_COOKIE = "need_oauth_state"
STATE_COOKIE_PATH = f"{API_PREFIX}/auth/google"
REFRESH_COOKIE_PATH = f"{API_PREFIX}/auth"


def get_settings(request: Request) -> Settings:
    return request.app.state.settings


def get_google(request: Request) -> GoogleOAuthClient:
    return request.app.state.google


def get_sms(request: Request) -> SmsSender:
    return request.app.state.sms


Conn = Annotated[AsyncConnection, Depends(get_conn)]
SettingsDep = Annotated[Settings, Depends(get_settings)]


def _client_ip(request: Request) -> str | None:
    return request.client.host if request.client else None


def _set_refresh_cookie(response: Response, settings: Settings, refresh_token: str) -> None:
    response.set_cookie(
        settings.refresh_cookie_name,
        refresh_token,
        max_age=settings.refresh_token_ttl_days * 86400,
        path=REFRESH_COOKIE_PATH,
        domain=settings.cookie_domain,
        secure=settings.cookie_secure,
        httponly=True,
        samesite="lax",
    )


def _clear_refresh_cookie(response: Response, settings: Settings) -> None:
    response.delete_cookie(
        settings.refresh_cookie_name,
        path=REFRESH_COOKIE_PATH,
        domain=settings.cookie_domain,
        secure=settings.cookie_secure,
        httponly=True,
        samesite="lax",
    )


def _token_pair(response: Response, settings: Settings, session: service.Session) -> dict:
    """Web apps get the refresh token as an httpOnly cookie; mobile apps in the body."""
    is_web = session.client_app in WEB_APPS
    if is_web:
        _set_refresh_cookie(response, settings, session.refresh_token)
    return {
        "access_token": service.access_token_for(settings, session),
        "expires_in": settings.access_token_ttl_seconds,
        "refresh_token": None if is_web else session.refresh_token,
    }


def _auth_response(response: Response, settings: Settings, sign_in: service.SignIn) -> AuthResponse:
    user = sign_in.user
    return AuthResponse(
        **_token_pair(response, settings, sign_in.session),
        user=UserOut.model_validate(user),
        is_new_user=sign_in.is_new_user,
        needs_phone=user["needs_phone"],
        has_partner=user["has_partner"],
    )


# --- Google ---------------------------------------------------------------------


@router.get(
    "/google/login",
    status_code=status.HTTP_302_FOUND,
    response_class=RedirectResponse,
    summary="Start Google sign-in",
    description="Open this URL in the browser (web) or an in-app browser tab (mobile). "
    "`redirect` must be one of the addresses allowed for `app`.",
)
async def google_login(
    request: Request,
    conn: Conn,
    settings: SettingsDep,
    google: Annotated[GoogleOAuthClient, Depends(get_google)],
    app: Annotated[ClientApp, Query(description="Which app is signing in")],
    redirect: Annotated[str, Query(max_length=500, description="Where to return after sign-in")],
) -> RedirectResponse:
    url, state = await service.start_google_login(
        conn, settings, google, client_app=app, redirect=redirect, ip=_client_ip(request)
    )
    response = RedirectResponse(url, status_code=status.HTTP_302_FOUND)
    response.set_cookie(
        STATE_COOKIE,
        state,
        max_age=settings.oauth_login_ttl_seconds,
        path=STATE_COOKIE_PATH,
        secure=settings.cookie_secure,
        httponly=True,
        samesite="lax",  # sent on Google's top-level redirect back to the callback
    )
    return response


@router.get(
    "/google/callback",
    status_code=status.HTTP_302_FOUND,
    response_class=RedirectResponse,
    summary="Google redirects here after the user signs in",
    description="Redirects to the app's address with `?code=` (swap it at /auth/exchange) "
    "or `?error=` (e.g. access_denied, login_expired, account_blocked).",
)
async def google_callback(
    request: Request,
    conn: Conn,
    settings: SettingsDep,
    google: Annotated[GoogleOAuthClient, Depends(get_google)],
    state: Annotated[str | None, Query(max_length=200)] = None,
    code: Annotated[str | None, Query(max_length=2000)] = None,
    error: Annotated[str | None, Query(max_length=200)] = None,
) -> RedirectResponse:
    if not state:
        raise ApiError(400, "invalid_state", "This sign-in link is invalid. Please try again.")
    url = await service.complete_google_login(
        conn,
        settings,
        google,
        state=state,
        code=code,
        error=error,
        browser_state=request.cookies.get(STATE_COOKIE),
    )
    response = RedirectResponse(url, status_code=status.HTTP_302_FOUND)
    response.delete_cookie(STATE_COOKIE, path=STATE_COOKIE_PATH, secure=settings.cookie_secure, httponly=True)
    return response


@router.post("/exchange", response_model=AuthResponse, summary="Swap the one-time code for a session")
async def exchange(request: Request, response: Response, conn: Conn, settings: SettingsDep, body: ExchangeRequest):
    sign_in = await service.redeem_exchange_code(
        conn, settings, code=body.code, user_agent=request.headers.get("user-agent"), ip=_client_ip(request)
    )
    return _auth_response(response, settings, sign_in)


# --- phone OTP ------------------------------------------------------------------


@router.post(
    "/otp/send",
    status_code=status.HTTP_202_ACCEPTED,
    response_model=OtpSentResponse,
    summary="Send a sign-in code by SMS",
)
async def otp_send(
    request: Request,
    conn: Conn,
    settings: SettingsDep,
    sms: Annotated[SmsSender, Depends(get_sms)],
    body: OtpSendRequest,
):
    await service.send_login_otp(conn, settings, sms, phone=body.phone, ip=_client_ip(request))
    return OtpSentResponse(expires_in=settings.otp_ttl_seconds, resend_after=settings.otp_resend_cooldown_seconds)


@router.post("/otp/verify", response_model=AuthResponse, summary="Sign in with the SMS code")
async def otp_verify(request: Request, response: Response, conn: Conn, settings: SettingsDep, body: OtpVerifyRequest):
    sign_in = await service.verify_login_otp(
        conn,
        settings,
        phone=body.phone,
        code=body.code,
        client_app=body.app,
        user_agent=request.headers.get("user-agent"),
        ip=_client_ip(request),
    )
    return _auth_response(response, settings, sign_in)


# --- sessions -------------------------------------------------------------------


def _presented_refresh_token(request: Request, settings: Settings, body: RefreshRequest | None) -> str | None:
    return (body.refresh_token if body else None) or request.cookies.get(settings.refresh_cookie_name)


@router.post(
    "/refresh",
    response_model=TokenPair,
    summary="Get a new access token",
    description="Mobile apps send `refreshToken` in the body; web apps send nothing and rely on the cookie. "
    "The refresh token is replaced on every call, so always store the new one.",
)
async def refresh(
    request: Request,
    response: Response,
    conn: Conn,
    settings: SettingsDep,
    body: Annotated[RefreshRequest | None, Body()] = None,
):
    token = _presented_refresh_token(request, settings, body)
    if not token:
        raise ApiError(401, "invalid_refresh_token", "Session expired. Please sign in again.")
    session = await service.refresh_session(conn, settings, token)
    return TokenPair(**_token_pair(response, settings, session))


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT, summary="Sign out this device")
async def logout(
    request: Request,
    conn: Conn,
    settings: SettingsDep,
    body: Annotated[RefreshRequest | None, Body()] = None,
) -> Response:
    token = _presented_refresh_token(request, settings, body)
    if token:
        await service.revoke_session(conn, token)
    response = Response(status_code=status.HTTP_204_NO_CONTENT)
    _clear_refresh_cookie(response, settings)
    return response
