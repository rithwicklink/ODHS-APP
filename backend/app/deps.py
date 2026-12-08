"""FastAPI dependencies shared by the routers."""

from __future__ import annotations

import uuid
from dataclasses import dataclass
from typing import Annotated

import jwt
from fastapi import Depends, Request
from psycopg import AsyncConnection

from app import security
from app.auth.google import GoogleOAuthClient
from app.auth.sms import SmsSender
from app.config import Settings
from app.db import get_conn
from app.errors import ApiError


def get_settings(request: Request) -> Settings:
    return request.app.state.settings


def get_google(request: Request) -> GoogleOAuthClient:
    return request.app.state.google


def get_sms(request: Request) -> SmsSender:
    return request.app.state.sms


Conn = Annotated[AsyncConnection, Depends(get_conn)]
SettingsDep = Annotated[Settings, Depends(get_settings)]
SmsDep = Annotated[SmsSender, Depends(get_sms)]


@dataclass(frozen=True)
class Caller:
    user_id: uuid.UUID
    session_id: uuid.UUID


def _unauthorized(message: str = "Please sign in again.") -> ApiError:
    return ApiError(401, "unauthorized", message, headers={"WWW-Authenticate": "Bearer"})


async def get_caller(request: Request, conn: Conn, settings: SettingsDep) -> Caller:
    """The signed-in user, from `Authorization: Bearer <access token>`.

    The session is also checked in the database, so signing out or blocking an
    account takes effect at once instead of when the access token expires.
    """
    scheme, _, token = request.headers.get("authorization", "").partition(" ")
    if scheme.lower() != "bearer" or not token:
        raise _unauthorized("Sign in to continue.")
    try:
        claims = security.decode_access_token(token, signing_key=settings.jwt_signing_key.get_secret_value())
        user_id, session_id = uuid.UUID(claims["sub"]), uuid.UUID(claims["sid"])
    except (jwt.PyJWTError, ValueError):
        raise _unauthorized() from None

    active = await (
        await conn.execute(
            """
            SELECT 1
              FROM auth_sessions s JOIN users u ON u.id = s.user_id
             WHERE s.id = %s AND s.user_id = %s
               AND s.revoked_at IS NULL AND s.expires_at > now()
               AND NOT u.is_blocked
            """,
            (session_id, user_id),
        )
    ).fetchone()
    if active is None:
        raise _unauthorized()
    return Caller(user_id, session_id)


CallerDep = Annotated[Caller, Depends(get_caller)]
