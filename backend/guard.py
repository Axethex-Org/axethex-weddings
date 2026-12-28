"""Refusing requests that are too large or too many, before anything reads them."""

import json

from starlette.requests import Request
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from backend.config import settings
from backend.errors import Problem
from backend.limits import client_ip, limit

# The largest thing anyone sends is a guest list.
LARGEST = 1024 * 1024
# A whole family can share one address, and each open page asks every few seconds.
MOST_A_MINUTE = 1200


def _check(request: Request) -> None:
    if settings.hosted:
        limit("request", client_ip(request), MOST_A_MINUTE, 60)
    size = request.headers.get("content-length", "0")
    if not size.isdecimal() or int(size) > LARGEST:
        raise _too_large()


def _too_large() -> Problem:
    return Problem(413, "too_large", "That's too much to send at once.")


def _counted(receive: Receive) -> Receive:
    """Stop reading a request that turns out longer than it said, or never said."""
    read = 0

    async def counted() -> Message:
        nonlocal read
        message = await receive()
        read += len(message.get("body", b""))
        if read > LARGEST:
            raise _too_large()
        return message

    return counted


class Guard:
    """Check each request to the API."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        """Pass a request on, or refuse it."""
        if scope["type"] != "http" or not scope["path"].startswith("/api/"):
            await self.app(scope, receive, send)
            return
        try:
            _check(Request(scope))
        except Problem as problem:
            error = {"code": problem.code, "message": problem.detail, "details": None}
            headers = [(b"content-type", b"application/json")]
            start = {"type": "http.response.start", "status": problem.status_code}
            await send({**start, "headers": headers})
            body = json.dumps({"error": error}).encode()
            await send({"type": "http.response.body", "body": body})
            return
        await self.app(scope, _counted(receive), send)
