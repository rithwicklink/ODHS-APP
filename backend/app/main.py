"""FastAPI application. Run locally (from the backend/ folder) with:

    uvicorn app.main:create_app --factory --reload
"""

from __future__ import annotations

import asyncio
import contextlib
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import httpx
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.auth.google import GoogleOAuthClient
from app.auth.router import router as auth_router
from app.auth.sms import SmsSender, build_sms_sender
from app.bookings.router import partner_router as partner_jobs_router
from app.bookings.router import router as bookings_router
from app.bookings.service import expire_offers
from app.catalogue.router import router as catalogue_router
from app.config import API_PREFIX, Settings
from app.db import open_pool
from app.errors import register_error_handlers
from app.me.router import cities_router
from app.me.router import router as me_router
from app.partners.router import router as partner_router

log = logging.getLogger("need.api")


async def _expire_offers_forever(app: FastAPI, every_seconds: int) -> None:
    """Decline bookings whose partner did not answer in time (also checked on every booking read)."""
    while True:
        await asyncio.sleep(every_seconds)
        try:
            async with app.state.pool.connection() as conn:
                cancelled = await expire_offers(conn)
            if cancelled:
                log.info("declined %s unanswered booking(s)", cancelled)
        except Exception:  # keep the loop alive; the next round tries again
            log.exception("expiring booking offers failed")


def create_app(
    settings: Settings | None = None,
    *,
    google: GoogleOAuthClient | None = None,
    sms: SmsSender | None = None,
) -> FastAPI:
    """Build the app. Tests pass their own settings and fake Google/SMS clients."""
    settings = settings or Settings()  # type: ignore[call-arg]  (values come from the environment)

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        app.state.settings = settings
        app.state.pool = await open_pool(settings.database_url)
        async with httpx.AsyncClient(timeout=10) as http:
            app.state.google = google or GoogleOAuthClient(
                client_id=settings.google_client_id,
                client_secret=settings.google_client_secret.get_secret_value(),
                redirect_uri=settings.google_redirect_uri,
                http=http,
            )
            app.state.sms = sms or build_sms_sender(settings.sms_provider)
            expiry = (
                asyncio.create_task(_expire_offers_forever(app, settings.offer_expiry_interval_seconds))
                if settings.offer_expiry_interval_seconds
                else None
            )
            try:
                yield
            finally:
                if expiry:
                    expiry.cancel()
                    with contextlib.suppress(asyncio.CancelledError):
                        await expiry
                await app.state.pool.close()

    app = FastAPI(
        title="Need API",
        version="0.1.0",
        lifespan=lifespan,
        docs_url=f"{API_PREFIX}/docs",
        openapi_url=f"{API_PREFIX}/openapi.json",
    )
    if settings.cors_origins:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=settings.cors_origins,
            allow_credentials=True,  # the web app's refresh cookie
            allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
            allow_headers=["Authorization", "Content-Type"],
        )
    register_error_handlers(app)
    app.include_router(auth_router, prefix=API_PREFIX)
    app.include_router(me_router, prefix=API_PREFIX)
    app.include_router(cities_router, prefix=API_PREFIX)
    app.include_router(catalogue_router, prefix=API_PREFIX)
    app.include_router(bookings_router, prefix=API_PREFIX)
    app.include_router(partner_jobs_router, prefix=API_PREFIX)
    app.include_router(partner_router, prefix=API_PREFIX)
    return app
