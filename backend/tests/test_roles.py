"""The permission table in docs/PLAN.md, and one wedding never opening another."""

import re
from typing import Any

import pytest

from backend.main import app
from backend.tests.conftest import API, WEDDING, Family, Someone

NOBODY = "00000000-0000-0000-0000-000000000000"
OPERATIONS = {
    details["operationId"]: (method.upper(), path)
    for path, methods in app.openapi()["paths"].items()
    for method, details in methods.items()
    if "{wedding_id}" in path
}
ORGANISER = {
    "change_role",
    "hand_over",
    "remove_member",
    "create_member_invitation",
    "email_member_invitation",
    "list_member_invitations",
    "revoke_member_invitation",
    "delete_wedding",
    "delete_guest_list",
}
EVERYONE = {
    "get_wedding",
    "get_overview",
    "get_traditions",
    "list_members",
    "leave_wedding",
    "get_revision",
    "list_activity",
    "list_ceremonies",
    "create_detail",
    "list_detail_versions",
    "report_ceremony",
    "list_reviews",
    "record_review",
    "get_calendar",
    "get_preparations",
    "create_item",
    "update_item",
    "delete_item",
    "list_tasks",
    "create_task",
    "update_task",
    "delete_task",
    "count_guests",
    "get_reply_totals",
    "list_drafts",
    "clear_draft",
}


def _refused(person: Someone, family: Family, operation: str) -> bool:
    """Whether someone's role alone stops them. An empty body is enough to tell."""
    method, path = OPERATIONS[operation]
    path = path.replace("{wedding_id}", family.wedding)
    path = path.replace("{side}", "one")
    reply = person.client.request(method, re.sub(r"\{\w+\}", NOBODY, path), json={})
    return reply.status_code == 403


@pytest.mark.parametrize("operation", sorted(OPERATIONS))
def test_what_a_contributor_may_do(family: Family, operation: str) -> None:
    assert _refused(family.chen, family, operation) == (operation not in EVERYONE)


@pytest.mark.parametrize("operation", sorted(OPERATIONS))
def test_what_a_coordinator_may_do(family: Family, operation: str) -> None:
    assert _refused(family.ben, family, operation) == (operation in ORGANISER)


def _other_wedding(family: Family) -> str:
    return family.outsider.ask("POST", "/weddings", WEDDING, 201)["id"]


def test_ids_from_another_wedding_open_nothing(family: Family) -> None:
    """An organiser can't reach another wedding's things through their own."""
    ceremony = family.ceremony()
    event = family.event()
    home = family.household("The Example family", [event])
    task = family.asha.ask("POST", f"{family.path}/tasks", {"title": "Call"}, 201)
    people = family.asha.ask("POST", f"{family.path}/people", {"name": "Uma"}, 201)
    person = people["people"][0]["id"]
    detail = family.asha.ask(
        "POST",
        f"{family.path}/ceremonies/{ceremony['id']}/details",
        {"kind": "meaning", "text": "Our way"},
        201,
    )["details"][0]["id"]
    mine = f"/weddings/{_other_wedding(family)}"
    olive = family.outsider
    path = f"{mine}/ceremonies"
    hers = olive.ask("POST", path, {"name": "Example B"}, 201)["id"]
    known = {"title": "x", "time_zone": "UTC", "version": 1}
    tries: list[tuple[str, str, Any]] = [
        (
            "PUT",
            f"/ceremonies/{ceremony['id']}",
            {"name": "x", "version": 1},
        ),
        ("DELETE", f"/ceremonies/{ceremony['id']}", None),
        ("POST", f"/ceremonies/{ceremony['id']}/combine", {"into": hers}),
        ("POST", f"/ceremonies/{hers}/combine", {"into": ceremony["id"]}),
        ("PUT", "/ceremonies/order", {"ceremony_ids": [ceremony["id"]]}),
        ("GET", f"/ceremonies/{ceremony['id']}/details/{detail}/versions", None),
        ("DELETE", f"/ceremonies/{ceremony['id']}/details/{detail}", None),
        ("PUT", f"/events/{event}", known),
        ("DELETE", f"/events/{event}", None),
        ("POST", "/events", {**known, "ceremony_id": ceremony["id"]}),
        (
            "POST",
            "/advised-dates",
            {"advised": "x", "advised_by": "y", "event_id": event},
        ),
        ("PUT", f"/tasks/{task['id']}", {"title": "x", "version": 1}),
        ("POST", "/tasks", {"title": "x", "ceremony_id": ceremony["id"]}),
        ("DELETE", f"/tasks/{task['id']}", None),
        ("PUT", f"/people/{person}", {"name": "x"}),
        ("POST", "/roles", {"ceremony_id": ceremony["id"], "role": "x"}),
        ("POST", "/items", {"ceremony_id": ceremony["id"], "title": "x"}),
        ("PUT", f"/guests/{home}", {"name": "x"}),
        ("DELETE", f"/guests/{home}", None),
        ("POST", "/guests", {"name": "x", "event_ids": [event]}),
        ("POST", "/guest-groups", {"name": "x", "event_ids": [event]}),
        ("POST", f"/guests/{home}/link", {}),
        ("POST", f"/guests/{home}/shared", None),
        ("POST", f"/guests/{home}/link/replace", None),
        (
            "PUT",
            f"/guests/{home}/reply",
            {"answers": [{"event_id": event, "answer": "no"}]},
        ),
        (
            "POST",
            "/review-requests",
            {"reviewer_name": "x", "ceremony_ids": [ceremony["id"]]},
        ),
    ]
    for method, path, body in tries:
        reply = olive.client.request(method, API + mine + path, json=body)
        assert reply.status_code == 404, (method, path, reply.text)
    assert len(family.asha.ask("GET", f"{family.path}/guests")["households"]) == 1


def test_a_contributor_sees_only_how_many_guests(family: Family) -> None:
    event = family.event()
    family.household("The Secret family", [event], phone="+919876543210", children=1)
    chen = family.chen
    chen.refused("GET", f"{family.path}/guests", 403)
    counts = chen.ask("GET", f"{family.path}/guests/count")
    assert counts == {"households": 1, "adults": 2, "children": 1}
    seen = [
        chen.ask("GET", f"{family.path}{path}")
        for path in ("/activity", "/overview", "/calendar", "/replies/totals")
    ]
    assert "Secret" not in str(seen)
    assert "98765" not in str(seen)
