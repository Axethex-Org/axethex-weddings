"""Rules that every operation follows."""

import re
from typing import Any

import pytest
from fastapi.testclient import TestClient

from backend.logs import EXTRAS
from backend.main import app
from backend.tests.conftest import API, Family

SCHEMA = app.openapi()
OPERATIONS = [
    (method.upper(), path, details)
    for path, methods in SCHEMA["paths"].items()
    for method, details in methods.items()
]
PUBLIC = {
    "health",
    "get_config",
    "preview_member_invitation",
    "open_review",
    "answer_review",
    "open_guest_invitation",
    "reply_to_invitation",
    "unsubscribe",
    "run_job",
}


def test_every_operation_has_an_id_and_a_description() -> None:
    ids = [details["operationId"] for _, _, details in OPERATIONS]
    assert len(set(ids)) == len(ids)
    assert all(details.get("description") for _, _, details in OPERATIONS)


def _fill(path: str, wedding_id: str) -> str:
    path = path.replace("{wedding_id}", wedding_id)
    return re.sub(r"\{\w+\}", "00000000-0000-0000-0000-000000000000", path)


WEDDING_OPERATIONS = [each for each in OPERATIONS if "{wedding_id}" in each[1]]


@pytest.mark.parametrize(
    ("method", "path", "details"),
    WEDDING_OPERATIONS,
    ids=[each[2]["operationId"] for each in WEDDING_OPERATIONS],
)
def test_an_outsider_finds_no_wedding(
    family: Family, method: str, path: str, details: dict[str, Any]
) -> None:
    """Changing an id in the address never opens someone else's wedding."""
    real = family.outsider.client.request(method, _fill(path, family.wedding), json={})
    made_up = family.outsider.client.request(method, _fill(path, "made-up"), json={})
    assert real.status_code == 404
    assert real.json() == made_up.json()


@pytest.mark.parametrize(
    ("method", "path", "details"),
    [each for each in OPERATIONS if each[2]["operationId"] not in PUBLIC],
    ids=lambda value: value.get("operationId") if isinstance(value, dict) else "",
)
def test_signing_in_is_needed(method: str, path: str, details: dict[str, Any]) -> None:
    reply = TestClient(app).request(method, _fill(path, "any"), json={})
    assert reply.status_code == 401
    assert reply.json()["error"]["code"] == "signed_out"


def test_health_and_headers() -> None:
    reply = TestClient(app).get(f"{API}/health")
    assert reply.json()["status"] == "ok"
    assert reply.headers["x-content-type-options"] == "nosniff"
    assert "frame-ancestors 'none'" in reply.headers["content-security-policy"]
    assert reply.headers["x-request-id"]
    assert reply.headers["cache-control"] == "no-store"


def test_errors_leave_out_what_was_sent(family: Family) -> None:
    reply = family.asha.client.post(
        f"{API}/weddings",
        json={"partner_one": "", "partner_two": "Sam", "time_zone": "XXX"},
    )
    error = reply.json()["error"]
    assert reply.status_code == 422
    assert {each["field"] for each in error["details"]} == {"partner_one", "time_zone"}
    assert "XXX" not in reply.text


def test_an_unknown_address_is_not_found() -> None:
    assert TestClient(app).get("/api/nothing").status_code == 404


def test_logs_keep_only_safe_fields() -> None:
    assert not {"email", "token", "path", "body", "user_id"} & set(EXTRAS)
