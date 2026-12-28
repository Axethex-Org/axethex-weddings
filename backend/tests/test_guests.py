"""Guests, invitations, sharing and replies."""

import csv
import io
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from typing import Any
from urllib.parse import parse_qs, urlsplit

import pytest
import sqlalchemy as sa
from fastapi.testclient import TestClient

from backend.db import engine, now
from backend.erase import erase
from backend.guests import tidy_phone
from backend.main import app
from backend.tables import (
    approvals,
    events,
    export_log,
    households,
    metadata,
    rsvps,
    shares,
    weddings,
)
from backend.tests.conftest import API, Family, Someone


def _guest() -> Someone:
    """Someone with a link and no account."""
    person = Someone("Guest")
    person.client.headers.pop("Authorization")
    return person


def _shared(family: Family) -> tuple[str, str, str]:
    """Return an event, a household invited to it, and the household's secret."""
    event = family.event()
    home = family.household("The Example family", [event], phone="+91 98765-43210")
    family.write_invitation()
    family.approve()
    token = family.guest_token(home)
    family.asha.ask("POST", f"{family.path}/guests/{home}/shared")
    return event, home, token


@pytest.mark.parametrize(
    ("given", "code", "tidied"),
    [
        ("+91 98765-43210", "", "919876543210"),
        ("0091 98765 43210", "", "919876543210"),
        ("098765 43210", "91", "919876543210"),
        ("+44 (0)20 7946 0000".replace("(0)", ""), "", "442079460000"),
        ("", "", ""),
    ],
)
def test_numbers_are_made_ready_for_whatsapp(
    given: str, code: str, tidied: str
) -> None:
    assert tidy_phone(given, code) == tidied


@pytest.mark.parametrize(
    "given", ["98765 43210", "+12", "+91 98765 abcde", "+0123456789"]
)
def test_numbers_that_could_reach_a_stranger_are_refused(given: str) -> None:
    with pytest.raises(ValueError, match="number"):
        tidy_phone(given)


# The guest list


def _file(rows: int) -> str:
    lines = [f"Household {n},2,1,Friends,hi,+9198765{n:05}" for n in range(rows)]
    return "\ufeffName,Adults,Children,Group,Language,Phone\n" + "\n".join(lines)


def test_importing_300_households(family: Family) -> None:
    path = f"{family.path}/guests/import"
    file = {"text": _file(300)}
    seen = family.asha.ask("POST", f"{path}/preview", file)
    assert (seen["ready"], seen["duplicates"], seen["with_problems"]) == (300, 0, 0)
    assert family.asha.ask("GET", f"{family.path}/guests/count")["households"] == 0
    made = family.asha.ask("POST", path, file, 201)
    assert made["added"] == 300
    assert [group["name"] for group in made["guests"]["groups"]] == ["Friends"]
    assert family.asha.ask("POST", path, file, 201)["added"] == 0


def test_problems_and_duplicates_in_a_file(family: Family) -> None:
    text = (
        "name;adults;phone\nUma;2;+919876543210\n;1;\nDev;many;\n"
        "uma;1;\nLee;1;98765 43210\n\nRay;1;+91 98765 43210\n"
    )
    rows = family.asha.ask(
        "POST", f"{family.path}/guests/import/preview", {"text": text}
    )["rows"]
    problems = {row["line"]: row["problems"] for row in rows if row["problems"]}
    assert set(problems) == {3, 4, 6}
    assert [row["line"] for row in rows if row["duplicate"]] == [5, 8]
    body = {"text": text, "country_code": "91", "include_duplicates": True}
    assert (
        family.asha.ask("POST", f"{family.path}/guests/import", body, 201)["added"] == 4
    )


def test_a_file_without_a_name_column(family: Family) -> None:
    path = f"{family.path}/guests/import/preview"
    message = family.asha.refused("POST", path, 422, {"text": "a,b\n1,2"})
    assert "name" in message


def test_an_export_cannot_run_as_a_formula_and_is_logged(family: Family) -> None:
    event = family.event("=1+1")
    family.household("=HYPERLINK(1)", [event], phone="+919876543210")
    file = family.ben.ask("POST", f"{family.path}/guests/export")
    rows = list(csv.reader(io.StringIO(file["text"])))
    assert not [cell for row in rows for cell in row if cell[:1] in tuple("=+-@")]
    with engine.begin() as db:
        logged = db.execute(
            sa.select(export_log.c.households, export_log.c.exported_by).where(
                export_log.c.wedding_id == family.wedding
            )
        ).one()
    assert logged == (1, family.ben.id)
    # What we export can come back in.
    path = f"{family.path}/guests/import/preview"
    again = family.asha.ask("POST", path, {"text": file["text"]})
    assert again["rows"][0]["phone"] == "919876543210"


def test_groups_decide_events_unless_a_household_has_its_own(family: Family) -> None:
    one, two = family.event("One"), family.event("Two")
    group = {"name": "Friends", "event_ids": [one]}
    made = family.asha.ask("POST", f"{family.path}/guest-groups", group, 201)
    group_id = made["groups"][0]["id"]
    family.household("Follows", None, group_id=group_id)  # type: ignore[arg-type]
    family.household("Differs", [one, two], group_id=group_id)
    homes = family.asha.ask("GET", f"{family.path}/guests")["households"]
    assert {each["name"]: each["event_ids"] for each in homes} == {
        "Follows": [one],
        "Differs": [one, two],
    }
    again = {"name": "friends"}
    family.asha.refused("POST", f"{family.path}/guest-groups", 409, again)
    after = family.asha.ask("DELETE", f"{family.path}/guest-groups/{group_id}")
    assert after["groups"] == []


# Approval


def test_nothing_is_shared_without_approval(family: Family) -> None:
    event = family.event()
    home = family.household("The Example family", [event])
    path = f"{family.path}/guests/{home}"
    for step in (lambda: None, family.write_invitation):
        step()
        family.asha.refused("POST", f"{path}/link", 409, {})
        family.asha.refused("POST", f"{path}/shared", 409)
    family.approve()
    assert family.guest_token(home)


def test_what_stops_an_approval(family: Family) -> None:
    def to_do() -> list[str]:
        return family.asha.ask("GET", f"{family.path}/invitation")["to_do"]

    assert to_do() == ["Write your invitation."]
    draft = family.event("Dinner", status="draft")
    family.household("One", [draft])
    family.household("Two", [])
    family.write_invitation(language="both", unchecked_en=True)
    assert to_do() == [
        "Check the English words that AI wrote.",
        "Write the heading and message in Hindi.",
        "Choose events for the 1 households that have none.",
        "Confirm the date of “Dinner”.",
    ]
    now = family.asha.ask("GET", f"{family.path}/invitation")
    path = f"{family.path}/invitation/approve"
    family.asha.refused("POST", path, 422, {"fingerprint": now["fingerprint"]})


def _status(family: Family) -> str:
    return family.asha.ask("GET", f"{family.path}/invitation")["status"]


def test_any_change_a_guest_would_see_withdraws_the_approval(family: Family) -> None:
    event, home, _ = _shared(family)
    group = {"name": "x"}

    def words() -> None:
        family.write_invitation(heading_en="Changed")

    def place() -> None:
        body = {
            "title": "Example event",
            "date": "2027-11-20",
            "start_time": "10:00",
            "time_zone": "Asia/Kolkata",
            "status": "confirmed",
            "place": "Somewhere new",
            "version": 1,
        }
        family.ben.ask("PUT", f"{family.path}/events/{event}", body)

    def someone_new() -> None:
        family.household("Another", [event])

    def their_name() -> None:
        body = {"name": "Renamed", "event_ids": [event]}
        family.asha.ask("PUT", f"{family.path}/guests/{home}", body)

    for change in (words, place, someone_new, their_name):
        assert _status(family) == "approved"
        change()
        assert _status(family) == "draft", change.__name__
        family.approve()
    family.asha.ask("POST", f"{family.path}/guest-groups", group, 201)
    assert _status(family) == "approved"


def test_an_approval_is_of_what_was_seen(family: Family) -> None:
    family.household("One", [family.event()])
    seen = family.write_invitation()["fingerprint"]
    family.write_invitation(heading_en="Changed by someone else")
    path = f"{family.path}/invitation/approve"
    assert "changed" in family.asha.refused("POST", path, 409, {"fingerprint": seen})


# Sharing


def test_whatsapp_opens_with_the_right_person_and_link(family: Family) -> None:
    _, home, token = _shared(family)
    link = family.asha.ask("POST", f"{family.path}/guests/{home}/link", {"again": True})
    address = urlsplit(link["whatsapp_url"])
    assert (address.netloc, address.path) == ("wa.me", "/919876543210")
    assert parse_qs(address.query)["text"] == [link["message"]]
    assert link["url"] in link["message"]
    assert link["url"].endswith(f"/i#{token}")
    assert "Mira and Sam" in link["message"]


def test_a_household_without_a_number_still_gets_a_link(family: Family) -> None:
    home = family.household("No phone", [family.event()], language="hi")
    family.write_invitation()
    family.approve()
    link = family.asha.ask("POST", f"{family.path}/guests/{home}/link", {})
    assert link["whatsapp_url"].startswith("https://wa.me/?text=")
    assert link["message"].startswith("प्रिय")


def test_sharing_again_is_asked_about(family: Family) -> None:
    _, home, _ = _shared(family)
    path = f"{family.path}/guests/{home}"
    reply = family.asha.ask("POST", f"{path}/link", {}, 409)
    assert reply["error"]["code"] == "already_shared"
    after = family.asha.ask("DELETE", f"{path}/shared")
    assert after["households"][0]["status"] == "not_shared"
    family.asha.ask("POST", f"{path}/link", {})


def test_no_more_messages(family: Family) -> None:
    event, home, _ = _shared(family)
    body = {"name": "The Example family", "adults": 2, "event_ids": [event]}
    path = f"{family.path}/guests/{home}"
    family.asha.ask("PUT", path, {**body, "no_more_messages": True})
    family.asha.refused("POST", f"{path}/link", 409, {"again": True})
    family.asha.refused("POST", f"{path}/shared", 409)


def test_a_change_after_sharing_says_who_is_affected(family: Family) -> None:
    event, _, _ = _shared(family)
    family.household("Not sent yet", [event])
    body = {
        "title": "Example event",
        "date": "2027-11-21",
        "time_zone": "Asia/Kolkata",
        "status": "confirmed",
        "version": 1,
    }
    calendar = family.asha.ask("PUT", f"{family.path}/events/{event}", body)
    assert calendar["events"][0]["out_of_date"] == 1
    homes = family.asha.ask("GET", f"{family.path}/guests")["households"]
    changed = {each["name"]: each["out_of_date"] for each in homes}
    assert changed == {"The Example family": True, "Not sent yet": False}


def test_nothing_mentions_delivery() -> None:
    names = {column.name for table in metadata.tables.values() for column in table.c}
    assert not {name for name in names if "deliver" in name or "seen_by" in name}


# The guest's page


def _answer(event: str, **details: Any) -> dict[str, Any]:
    return {
        "answers": [{"event_id": event, "answer": "yes", "attending": 2, **details}]
    }


def test_a_guest_sees_only_their_own_invitation(family: Family) -> None:
    event, _, token = _shared(family)
    other = family.event("Private dinner")
    family.household("The Secret family", [event, other])
    family.approve()
    page = _guest().ask("POST", "/rsvp/open", {"token": token})
    assert page["household_name"] == "The Example family"
    assert [each["id"] for each in page["events"]] == [event]
    assert "Secret" not in str(page)
    assert "Private dinner" not in str(page)
    assert "98765" not in str(page)
    sneaky = {"token": token, **_answer(other)}
    _guest().refused("POST", "/rsvp/reply", 404, sneaky)


def test_a_guest_sees_what_was_approved_not_a_draft(family: Family) -> None:
    _, _, token = _shared(family)
    family.write_invitation(heading_en="Half-finished")
    page = _guest().ask("POST", "/rsvp/open", {"token": token})
    assert page["words"]["heading_en"] == "Come and celebrate"


def test_replying_and_changing_your_mind(family: Family) -> None:
    event, _, token = _shared(family)
    guest = _guest()
    body = {"token": token, **_answer(event), "dietary": "No nuts"}
    assert guest.ask("POST", "/rsvp/reply", body)["reply"]["dietary"] == "No nuts"
    totals = family.chen.ask("GET", f"{family.path}/replies/totals")
    assert totals["events"][0]["attending"] == 2
    assert totals["with_dietary"] == 1
    assert "No nuts" not in str(totals)
    body = {"token": token, **_answer(event, answer="no")}
    guest.ask("POST", "/rsvp/reply", body)
    total = family.chen.ask("GET", f"{family.path}/replies/totals")["events"][0]
    assert (total["yes"], total["no"], total["attending"]) == (0, 1, 0)
    crowd = {"token": token, **_answer(event, attending=9)}
    guest.refused("POST", "/rsvp/reply", 422, crowd)
    nobody = {"token": token, **_answer(event, attending=0)}
    guest.refused("POST", "/rsvp/reply", 422, nobody)
    news = family.ben.ask("GET", "/notifications")["notifications"][0]
    assert news["kind"] == "replies"
    assert "Example family" not in news["text"]


def test_replies_close(family: Family) -> None:
    event = family.event()
    home = family.household("Late", [event])
    family.write_invitation(reply_by=str(date.today() - timedelta(days=2)))
    family.approve()
    token = family.guest_token(home)
    page = _guest().ask("POST", "/rsvp/open", {"token": token})
    assert not page["can_reply"]
    body = {"token": token, **_answer(event)}
    _guest().refused("POST", "/rsvp/reply", 409, body)
    path = f"{family.path}/guests/{home}/reply"
    family.ben.ask("PUT", path, _answer(event), 204)
    shown = family.asha.ask("GET", f"{family.path}/guests")["households"][0]
    assert shown["status"] == "replied"
    assert shown["reply"]["entered_by"] == family.ben.id


def test_links_stop_working(family: Family) -> None:
    event, home, token = _shared(family)
    path = f"{family.path}/guests/{home}/link"
    family.asha.ask("POST", f"{path}/replace")
    _guest().refused("POST", "/rsvp/open", 404, {"token": token})
    token = family.guest_token(home)
    _guest().ask("POST", "/rsvp/open", {"token": token})
    family.asha.ask("DELETE", path)
    _guest().refused("POST", "/rsvp/open", 410, {"token": token})
    family.asha.ask("POST", f"{path}/replace")
    token = family.guest_token(home)
    with engine.begin() as db:
        long_ago = date.today() - timedelta(days=40)
        db.execute(events.update().where(events.c.id == event).values(date=long_ago))
    _guest().refused("POST", "/rsvp/open", 410, {"token": token})


def test_one_kind_of_link_never_works_as_another(family: Family) -> None:
    _, _, guest_token = _shared(family)
    path = f"{family.path}/member-invitations"
    member_token = family.asha.ask("POST", path, {}, 201)["token"]
    body = {"reviewer_name": "Nani", "ceremony_ids": [family.ceremony()["id"]]}
    path = f"{family.path}/review-requests"
    review_token = family.asha.ask("POST", path, body, 201)["token"]
    doors = {
        "/rsvp/open": guest_token,
        "/reviews/open": review_token,
        "/member-invitations/preview": member_token,
    }
    for path, right in doors.items():
        for token in doors.values():
            status = 200 if token == right else 404
            _guest().ask("POST", path, {"token": token}, status)


def test_the_database_alone_cannot_rebuild_a_link(family: Family) -> None:
    _, _, token = _shared(family)
    with engine.begin() as db:
        kept = db.execute(sa.select(households)).mappings().all()
    assert token not in str([dict(row) for row in kept])


# Erasing


def _rows(table: sa.Table, wedding: str) -> int:
    with engine.begin() as db:
        query = sa.select(sa.func.count()).where(table.c.wedding_id == wedding)
        return db.scalar(query) or 0


def test_guests_are_erased_after_a_warning(family: Family) -> None:
    event, _, token = _shared(family)
    _guest().ask("POST", "/rsvp/reply", {"token": token, **_answer(event)})
    with engine.begin() as db:
        ended = date.today() - timedelta(days=200)
        db.execute(events.update().where(events.c.id == event).values(date=ended))
    erase()
    assert _rows(households, family.wedding) == 1
    news = family.asha.ask("GET", "/notifications")["notifications"][0]["text"]
    assert "Export them first" in news
    with engine.begin() as db:
        warned = now() - timedelta(days=15)
        db.execute(
            weddings.update()
            .where(weddings.c.id == family.wedding)
            .values(guests_warned_at=warned)
        )
    erase()
    for table in (households, rsvps, shares):
        assert _rows(table, family.wedding) == 0
    body = {"name": "Too late", "event_ids": []}
    family.asha.refused("POST", f"{family.path}/guests", 409, body)


def test_a_deleted_wedding_is_erased_completely(family: Family) -> None:
    _shared(family)
    family.ceremony()
    family.asha.ask("DELETE", family.path, status=204)
    family.ben.refused("GET", family.path, 404)
    with engine.begin() as db:
        db.execute(
            weddings.update()
            .where(weddings.c.id == family.wedding)
            .values(deleted_at=now() - timedelta(days=31))
        )
    assert erase() >= 1
    for table in metadata.tables.values():
        if "wedding_id" in table.c:
            assert _rows(table, family.wedding) == 0, table.name
    assert _rows(approvals, family.wedding) == 0


def test_two_taps_on_send_make_one_reply(family: Family) -> None:
    event, _, token = _shared(family)
    body = {"token": token, **_answer(event)}

    def reply(_: int) -> int:
        client = TestClient(app, raise_server_exceptions=False)
        return client.post(f"{API}/rsvp/reply", json=body).status_code

    with ThreadPoolExecutor(8) as people:
        assert set(people.map(reply, range(24))) == {200}
    assert _rows(rsvps, family.wedding) == 1
