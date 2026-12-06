"""PostgreSQL connection pool (psycopg 3, async)."""

from __future__ import annotations

from collections.abc import AsyncIterator

from fastapi import Request
from psycopg import AsyncConnection
from psycopg.rows import dict_row
from psycopg_pool import AsyncConnectionPool


async def open_pool(database_url: str) -> AsyncConnectionPool:
    pool = AsyncConnectionPool(
        database_url,
        min_size=1,
        max_size=10,
        open=False,
        # autocommit: code opens transactions explicitly with conn.transaction()
        kwargs={"row_factory": dict_row, "autocommit": True, "application_name": "need-api"},
    )
    await pool.open(wait=True, timeout=10)
    return pool


async def get_conn(request: Request) -> AsyncIterator[AsyncConnection]:
    """FastAPI dependency: one pooled connection per request."""
    async with request.app.state.pool.connection() as conn:
        yield conn
