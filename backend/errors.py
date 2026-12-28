"""Errors, which all reach the client in one shape."""

import logging
from typing import Any

from fastapi import FastAPI, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

log = logging.getLogger("axethex")


class Problem(HTTPException):
    """A request we refuse, with a reason a person can act on."""

    def __init__(
        self, status: int, code: str, message: str, details: Any = None
    ) -> None:
        super().__init__(status, message)
        self.code = code
        self.details = details


def not_found(what: str = "page") -> Problem:
    """Return the same reply for things that don't exist and things you can't see."""
    return Problem(404, "not_found", f"We couldn't find that {what}.")


def not_allowed(message: str) -> Problem:
    """Return a refusal for a member without the permission."""
    return Problem(403, "not_allowed", message)


def conflict(message: str, details: Any = None) -> Problem:
    """Return a refusal because of the current state of things."""
    return Problem(409, "conflict", message, details)


def invalid(message: str) -> Problem:
    """Return a refusal for a value that breaks a rule."""
    return Problem(422, "invalid", message)


def _reply(status: int, code: str, message: str, details: Any = None) -> JSONResponse:
    error = {"code": code, "message": message, "details": jsonable_encoder(details)}
    return JSONResponse({"error": error}, status_code=status)


def install(app: FastAPI) -> None:
    """Make every error use the same envelope."""

    @app.exception_handler(HTTPException)
    async def refused(_: Request, error: HTTPException) -> JSONResponse:
        if isinstance(error, Problem):
            return _reply(error.status_code, error.code, error.detail, error.details)
        return _reply(error.status_code, "http_error", str(error.detail))

    @app.exception_handler(RequestValidationError)
    async def unprocessable(_: Request, error: RequestValidationError) -> JSONResponse:
        # The rejected values are left out, because they can be personal.
        fields = [
            {
                "field": ".".join(str(part) for part in each["loc"][1:]),
                "message": each["msg"].removeprefix("Value error, "),
            }
            for each in error.errors()
        ]
        message = "Please check the highlighted details."
        return _reply(422, "invalid", message, fields)

    @app.exception_handler(Exception)
    async def broken(_: Request, error: Exception) -> JSONResponse:
        log.error("unhandled error", exc_info=error)
        return _reply(500, "server_error", "Something went wrong. Please try again.")
