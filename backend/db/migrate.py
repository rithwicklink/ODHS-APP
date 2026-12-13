#!/usr/bin/env python3
"""Database migration runner for the Need (ODHS) PostgreSQL schema.

Applies the numbered SQL files in db/migrations/ (and optionally db/seed/) in
order, and records each applied file in a `schema_migrations` table so it is
never run twice. Each file runs in its own transaction: if a file fails,
nothing from that file is kept and the run stops.

Usage (from the backend/ folder)
--------------------------------
    pip install -r db/requirements.txt
    export DATABASE_URL=postgresql://postgres:password@localhost:5432/need

    python db/migrate.py                 # apply pending migrations
    python db/migrate.py --seed          # ... and the reference seed data
    python db/migrate.py --demo          # ... and demo partners/services (development only)
    python db/migrate.py --dry-run       # list what would run, change nothing
    python db/migrate.py status          # show applied / pending / changed files
    python db/migrate.py test            # run db/tests/*.sql (they roll back)

`--database-url URL` can be used instead of the DATABASE_URL variable.
On Windows PowerShell set the variable with:  $env:DATABASE_URL = "postgresql://..."

Rules
-----
* File names look like `001_users.sql`. They run in name order.
* Never edit a file that has already been applied to a shared database: the
  runner stores a checksum and refuses to continue if an applied file has
  changed. Add a new numbered file instead. (In local development you can
  simply drop and recreate the database.)
"""

from __future__ import annotations

import argparse
import hashlib
import os
import re
import sys
import time
from dataclasses import dataclass
from pathlib import Path

try:
    import psycopg
except ImportError:  # pragma: no cover - friendly message for a missing dependency
    sys.exit("psycopg is not installed. Run:  pip install -r db/requirements.txt")

DB_DIR = Path(__file__).resolve().parent
MIGRATIONS_DIR = DB_DIR / "migrations"
SEED_DIR = DB_DIR / "seed"
DEMO_DIR = DB_DIR / "demo"   # sample partners/services for development only
TESTS_DIR = DB_DIR / "tests"

FILE_PATTERN = re.compile(r"^(\d{3})_[a-z0-9_]+\.sql$")
# Arbitrary constant: only one migration run at a time per database.
ADVISORY_LOCK_KEY = 4_826_100_731

TRACKING_TABLE_SQL = """
CREATE TABLE IF NOT EXISTS schema_migrations (
    filename    text        PRIMARY KEY,           -- e.g. 'migrations/001_users.sql'
    checksum    char(64)    NOT NULL,              -- sha256 of the file contents
    applied_at  timestamptz NOT NULL DEFAULT now(),
    duration_ms integer     NOT NULL
)
"""


@dataclass(frozen=True)
class SqlFile:
    path: Path
    key: str        # path relative to db/, used as the tracking key
    checksum: str

    @property
    def sql(self) -> str:
        return self.path.read_text(encoding="utf-8")


def discover(directory: Path) -> list[SqlFile]:
    """Return the numbered .sql files in a directory, sorted, after validating names."""
    if not directory.is_dir():
        return []
    files: list[SqlFile] = []
    seen_numbers: dict[str, str] = {}
    for path in sorted(directory.glob("*.sql")):
        match = FILE_PATTERN.match(path.name)
        if not match:
            raise SystemExit(f"Bad file name {path.name!r} in {directory.name}/: expected NNN_name.sql")
        number = match.group(1)
        if number in seen_numbers:
            raise SystemExit(f"Two files share number {number}: {seen_numbers[number]} and {path.name}")
        seen_numbers[number] = path.name
        files.append(
            SqlFile(
                path=path,
                key=path.relative_to(DB_DIR).as_posix(),
                checksum=hashlib.sha256(path.read_bytes()).hexdigest(),
            )
        )
    return files


def connect(url: str) -> psycopg.Connection:
    try:
        # autocommit: transactions are opened explicitly, one per file
        return psycopg.connect(url, autocommit=True, application_name="need-migrate")
    except psycopg.OperationalError as exc:
        raise SystemExit(f"Could not connect to the database:\n  {exc}".rstrip()) from None


def applied_checksums(conn: psycopg.Connection) -> dict[str, str]:
    conn.execute(TRACKING_TABLE_SQL)
    rows = conn.execute("SELECT filename, checksum FROM schema_migrations").fetchall()
    return {filename: checksum for filename, checksum in rows}


def line_of(sql: str, position: str | None) -> int | None:
    """Convert Postgres's 1-based character position into a line number."""
    if not position or not position.isdigit():
        return None
    return sql.count("\n", 0, int(position) - 1) + 1


def describe_error(file: SqlFile, sql: str, exc: psycopg.Error) -> str:
    diag = exc.diag
    lines = [f"FAILED: {file.key}", f"  {diag.severity or 'ERROR'}: {diag.message_primary or exc}"]
    line = line_of(sql, diag.statement_position)
    if line:
        lines.append(f"  at line {line}: {sql.splitlines()[line - 1].strip()}")
    if diag.message_detail:
        lines.append(f"  DETAIL: {diag.message_detail}")
    if diag.message_hint:
        lines.append(f"  HINT: {diag.message_hint}")
    if diag.context:
        lines.append(f"  CONTEXT: {diag.context.strip()}")
    lines.append("Nothing from this file was applied. Fix it and run the script again.")
    return "\n".join(lines)


def check_changed(files: list[SqlFile], applied: dict[str, str]) -> list[SqlFile]:
    return [f for f in files if f.key in applied and applied[f.key] != f.checksum]


def cmd_up(conn: psycopg.Connection, files: list[SqlFile], dry_run: bool) -> int:
    conn.execute("SELECT pg_advisory_lock(%s)", (ADVISORY_LOCK_KEY,))
    try:
        applied = applied_checksums(conn)

        changed = check_changed(files, applied)
        if changed:
            print("These files were already applied but have been edited since:", file=sys.stderr)
            for f in changed:
                print(f"  {f.key}", file=sys.stderr)
            print(
                "Put schema changes in a new numbered file instead. In local development you can\n"
                "drop and recreate the database, then run this script again.",
                file=sys.stderr,
            )
            return 1

        pending = [f for f in files if f.key not in applied]
        if not pending:
            print("Database is up to date.")
            return 0

        for f in pending:
            if dry_run:
                print(f"would apply  {f.key}")
                continue
            sql = f.sql
            started = time.perf_counter()
            try:
                with conn.transaction():
                    conn.execute(sql)  # no parameters: the whole file runs as one script
                    duration_ms = round((time.perf_counter() - started) * 1000)
                    conn.execute(
                        "INSERT INTO schema_migrations (filename, checksum, duration_ms) VALUES (%s, %s, %s)",
                        (f.key, f.checksum, duration_ms),
                    )
            except psycopg.Error as exc:
                print(describe_error(f, sql, exc), file=sys.stderr)
                return 1
            print(f"applied  {f.key}  ({duration_ms} ms)")

        if dry_run:
            print(f"{len(pending)} file(s) pending. Nothing was changed (dry run).")
        else:
            print(f"Done: {len(pending)} file(s) applied.")
        return 0
    finally:
        conn.execute("SELECT pg_advisory_unlock(%s)", (ADVISORY_LOCK_KEY,))


def cmd_status(conn: psycopg.Connection, files: list[SqlFile]) -> int:
    applied = applied_checksums(conn)
    known = {f.key for f in files}
    counts = {"applied": 0, "pending": 0, "CHANGED": 0}
    for f in files:
        if f.key not in applied:
            state = "pending"
        elif applied[f.key] != f.checksum:
            state = "CHANGED"
        else:
            state = "applied"
        counts[state] += 1
        print(f"{state:<8} {f.key}")
    missing = sorted(set(applied) - known)
    for key in missing:
        print(f"{'MISSING':<8} {key}   (recorded in the database, file not found)")
    print(
        f"\n{counts['applied']} applied, {counts['pending']} pending, "
        f"{counts['CHANGED']} changed, {len(missing)} missing"
    )
    return 1 if counts["CHANGED"] or missing else 0


def cmd_test(conn: psycopg.Connection) -> int:
    """Run db/tests/*.sql. psql meta-commands (lines starting with a backslash) are skipped."""
    tests = sorted(TESTS_DIR.glob("*.sql"))
    if not tests:
        print("No test files found.")
        return 0
    for path in tests:
        sql = "\n".join(
            "" if line.lstrip().startswith("\\") else line  # keep line numbers stable
            for line in path.read_text(encoding="utf-8").splitlines()
        )
        try:
            conn.execute(sql)
        except psycopg.Error as exc:
            conn.execute("ROLLBACK")  # the test file opened its own transaction
            file = SqlFile(path, path.relative_to(DB_DIR).as_posix(), "")
            print(describe_error(file, sql, exc).rsplit("\n", 1)[0], file=sys.stderr)
            return 1
        print(f"passed  {path.relative_to(DB_DIR).as_posix()}")
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Apply the Need database migrations to PostgreSQL.",
        epilog="Commands: up (default), status, test.",
    )
    parser.add_argument("command", nargs="?", default="up", choices=["up", "status", "test"])
    parser.add_argument("--database-url", default=os.environ.get("DATABASE_URL"),
                        help="PostgreSQL connection URL (default: $DATABASE_URL)")
    parser.add_argument("--seed", action="store_true", help="also apply db/seed/*.sql after the migrations")
    parser.add_argument("--demo", action="store_true",
                        help="also apply db/demo/*.sql (sample catalogue for development; implies --seed)")
    parser.add_argument("--dry-run", action="store_true", help="show what would be applied without changing anything")
    args = parser.parse_args(argv)

    if not args.database_url:
        parser.error("set DATABASE_URL or pass --database-url")

    if args.demo and os.environ.get("ENVIRONMENT", "").lower() == "production":
        parser.error("--demo loads sample data and cannot be used when ENVIRONMENT=production")

    files = discover(MIGRATIONS_DIR)
    if args.seed or args.demo or args.command == "status":
        files += discover(SEED_DIR)
    demo_files = discover(DEMO_DIR)

    with connect(args.database_url) as conn:
        # Demo files are part of the run only when asked for, or (for status) once applied.
        if args.demo:
            files += demo_files
        elif args.command == "status":
            applied = applied_checksums(conn)
            files += [f for f in demo_files if f.key in applied]
        if args.command == "status":
            return cmd_status(conn, files)
        if args.command == "test":
            return cmd_test(conn)
        return cmd_up(conn, files, args.dry_run)


if __name__ == "__main__":
    sys.exit(main())
