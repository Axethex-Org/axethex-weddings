"""The AxeThex Weddings API, which also serves the built pages."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

import sqlalchemy as sa
from fastapi import APIRouter, FastAPI
from fastapi.responses import FileResponse
from fastapi.routing import APIRoute
from pydantic import BaseModel

from backend import (
    activity,
    ai_assistant,
    calendar,
    ceremonies,
    error_tracking,
    errors,
    guests,
    invitations,
    jobs,
    logs,
    members,
    people,
    profiles,
    reviews,
    rsvps,
    tasks,
    updates,
    weddings,
)
from backend.config import ROOT, settings
from backend.db import Db
from backend.guard import Guard

PAGES = ROOT / "dist" / "frontend" / "browser"
# Pages that open with a link of someone's own. Search engines must leave them out.
PRIVATE_PAGES = ("i", "review", "join", "confirm", "unsubscribe")
SECURITY = {
    "Content-Security-Policy": "; ".join(
        [
            "default-src 'self'",
            "img-src 'self' data:",
            f"connect-src 'self' {settings.supabase_url}",
            "style-src 'self' 'unsafe-inline'",
            "object-src 'none'",
            "frame-ancestors 'none'",
            "base-uri 'self'",
            "form-action 'self'",
        ]
    ),
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    "Permissions-Policy": "geolocation=(), microphone=()",
}
if settings.hosted:
    SECURITY["Strict-Transport-Security"] = "max-age=31536000"


class Health(BaseModel):
    status: str
    database: str


api = APIRouter(prefix="/api/v1")


@api.get("/health")
def health(db: Db) -> Health:
    """Check that the API and its database are working."""
    db.execute(sa.select(1))
    return Health(status="ok", database=db.dialect.name)


for part in (
    profiles,
    weddings,
    members,
    activity,
    ceremonies,
    reviews,
    calendar,
    people,
    tasks,
    guests,
    invitations,
    rsvps,
    ai_assistant,
    updates,
    jobs,
):
    api.include_router(part.router)


def _operation_id(route: APIRoute) -> str:
    return route.name


@asynccontextmanager
async def _running(_: FastAPI) -> AsyncIterator[None]:
    if settings.serverless:
        # A scheduler asks for the emails instead. See backend/jobs.py.
        yield
        return
    stop = updates.start()
    yield
    stop.set()


def create_app() -> FastAPI:
    """Put the app together."""
    logs.configure()
    if settings.sentry_dsn:
        error_tracking.start(settings.sentry_dsn, settings.environment)
    made = FastAPI(
        title="AxeThex Weddings",
        generate_unique_id_function=_operation_id,
        openapi_url="/api/openapi.json",
        docs_url=None if settings.hosted else "/api/docs",
        redoc_url=None,
        lifespan=_running,
    )
    errors.install(made)
    made.include_router(api)
    made.add_middleware(Guard)
    made.add_middleware(logs.RequestLog, headers=SECURITY)

    @made.get("/{path:path}", include_in_schema=False)
    def page(path: str) -> FileResponse:
        """Serve a built file, or the page that handles every other address."""
        if path.startswith("api/"):
            raise errors.not_found()
        return _page(path)

    return made


def _page(path: str) -> FileResponse:
    file = (PAGES / path).resolve()
    if path and file.is_file() and file.is_relative_to(PAGES):
        hashed = file.suffix in (".js", ".css", ".woff2") and "-" in file.stem
        age = "public, max-age=31536000, immutable" if hashed else "no-cache"
        return FileResponse(file, headers={"Cache-Control": age})
    index: Path = PAGES / "index.html"
    if not index.is_file():
        raise errors.not_found()
    headers = {"Cache-Control": "no-cache"}
    if path in PRIVATE_PAGES:
        headers["X-Robots-Tag"] = "noindex, nofollow"
    return FileResponse(index, headers=headers)


app = create_app()
