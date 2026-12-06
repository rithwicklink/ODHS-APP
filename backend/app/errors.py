"""Error types and handlers. Every error response has the same shape:

    {"error": {"code": "otp_invalid", "message": "...", ...extra fields}}
"""

from __future__ import annotations

from typing import Any

from fastapi import FastAPI, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic.alias_generators import to_camel


class ApiError(Exception):
    def __init__(
        self,
        status_code: int,
        code: str,
        message: str,
        *,
        headers: dict[str, str] | None = None,
        **extra: Any,
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message
        self.headers = headers
        self.extra = extra


class LoginFailed(Exception):
    """A Google sign-in that cannot complete. `code` is sent back to the app as ?error=."""

    def __init__(self, code: str) -> None:
        super().__init__(code)
        self.code = code


async def _api_error_handler(_: Request, exc: ApiError) -> JSONResponse:
    extra = {to_camel(key): value for key, value in exc.extra.items()}  # attempts_left -> attemptsLeft
    body = {"error": {"code": exc.code, "message": exc.message, **extra}}
    return JSONResponse(body, status_code=exc.status_code, headers=exc.headers)


async def _validation_error_handler(_: Request, exc: RequestValidationError) -> JSONResponse:
    details = [
        {"field": ".".join(str(p) for p in err["loc"][1:]) or None, "message": err["msg"]}
        for err in exc.errors()
    ]
    body = {"error": {"code": "validation_error", "message": "Invalid request", "details": details}}
    return JSONResponse(jsonable_encoder(body), status_code=422)


def register_error_handlers(app: FastAPI) -> None:
    app.add_exception_handler(ApiError, _api_error_handler)  # type: ignore[arg-type]
    app.add_exception_handler(RequestValidationError, _validation_error_handler)  # type: ignore[arg-type]
