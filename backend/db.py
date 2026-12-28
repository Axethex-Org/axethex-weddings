"""The database connection."""

from collections.abc import Iterator, Mapping
from datetime import UTC, datetime
from typing import Annotated, Any
from uuid import uuid4

import sqlalchemy as sa
from fastapi import Depends
from sqlalchemy import event
from sqlalchemy.exc import IntegrityError

from backend.config import settings

Row = Mapping[str, Any]


def make_engine(url: str) -> sa.Engine:
    """Return an engine, with SQLite set to behave like PostgreSQL."""
    if not url.startswith("sqlite"):
        # Supabase's pooler can't keep prepared statements.
        # A paused copy of the app would hold on to connections that others need.
        pool = sa.NullPool if settings.serverless else sa.QueuePool
        return sa.create_engine(
            url,
            poolclass=pool,
            pool_pre_ping=True,
            hide_parameters=True,
            connect_args={"prepare_threshold": None},
        )
    engine = sa.create_engine(url, hide_parameters=True)

    @event.listens_for(engine, "connect")
    def configure(connection: Any, _: Any) -> None:
        connection.isolation_level = None
        connection.execute("PRAGMA foreign_keys = ON")
        connection.execute("PRAGMA journal_mode = WAL")
        connection.execute("PRAGMA busy_timeout = 5000")

    @event.listens_for(engine, "begin")
    def begin(connection: sa.Connection) -> None:
        connection.exec_driver_sql("BEGIN IMMEDIATE")

    return engine


engine = make_engine(settings.database_url)


def connection() -> Iterator[sa.Connection]:
    """Open a transaction, commit on success and roll back on an error."""
    with engine.begin() as db:
        yield db


# The function scope commits before the reply is sent, so a client that has its
# reply always finds the change saved.
Db = Annotated[sa.Connection, Depends(connection, scope="function")]


def now() -> datetime:
    """Return the current time in UTC."""
    return datetime.now(UTC)


def new_id() -> str:
    """Return an id that can't be guessed."""
    return str(uuid4())


def one(db: sa.Connection, query: sa.Executable) -> Row | None:
    """Return the first row, or None."""
    row = db.execute(query).mappings().first()
    return dict(row) if row else None


def many(db: sa.Connection, query: sa.Executable) -> list[Row]:
    """Return every row."""
    return [dict(row) for row in db.execute(query).mappings()]


def count(db: sa.Connection, table: sa.Table, *where: Any) -> int:
    """Count the rows that match."""
    return db.scalar(sa.select(sa.func.count()).select_from(table).where(*where)) or 0


def insert_new(db: sa.Connection, table: sa.Table, **values: Any) -> bool:
    """Insert a row, or return False if another request got there first."""
    try:
        with db.begin_nested():
            db.execute(table.insert().values(**values))
    except IntegrityError:
        return False
    return True
