"""Sending errors to Sentry, without anything personal."""

from typing import Any

import sentry_sdk
from sentry_sdk.transport import Transport

PRIVATE = (
    "breadcrumbs",
    "extra",
    "logentry",
    "message",
    "request",
    "server_name",
    "user",
)


def _keep_safe_parts(event: Any, _: Any) -> Any:
    """Drop the text of errors, which can quote what someone wrote."""
    for error in event.get("exception", {}).get("values", []):
        error["value"] = ""
    for key in PRIVATE:
        event.pop(key, None)
    return event


def start(dsn: str, environment: str, transport: Transport | None = None) -> None:
    """Send errors to Sentry with their type and place in the code, and no more."""
    off: Any = {"mode": "off"}
    collect: Any = {
        "user_info": False,
        "cookies": off,
        "http_headers": {"request": off},
        "http_bodies": [],
        "url_query_params": off,
        "graphql": {"document": False, "variables": False},
        "gen_ai": {"inputs": False, "outputs": False},
        "mcp": {"inputs": False, "outputs": False},
        "database_query_data": False,
        "queues": False,
        "stack_frame_variables": False,
        "frame_context_lines": 0,
    }
    sentry_sdk.init(
        dsn=dsn,
        environment=environment,
        transport=transport,
        before_send=_keep_safe_parts,
        max_breadcrumbs=0,
        max_request_body_size="never",
        data_collection=collect,
    )
