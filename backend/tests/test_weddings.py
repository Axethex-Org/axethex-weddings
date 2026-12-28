"""Creating a wedding, its members and accounts."""

from collections.abc import Callable
from datetime import timedelta

import pytest

from backend import weddings as module
from backend.config import settings
from backend.db import engine, now
from backend.tables import member_invitations, notifications
from backend.tests.conftest import WEDDING, Family, Someone
from backend.updates import send_due
from standins import main as standins

People = Callable[[str], Someone]


def test_a_wedding_needs_only_the_names(someone: People) -> None:
    asha = someone("Asha")
    made = asha.ask("POST", "/weddings", WEDDING, 201)
    assert made["date_kind"] == "undecided"
    assert made["start_date"] is None
    assert made["my_role"] == "organiser"
    traditions = asha.ask("GET", f"/weddings/{made['id']}/traditions")
    assert not any(value for side in traditions.values() for value in side.values())


def test_both_partners_are_adults_who_agree(someone: People) -> None:
    body = {**WEDDING, "adults_agree": False}
    assert "adults" in someone("Asha").refused("POST", "/weddings", 422, body)


@pytest.mark.parametrize(
    ("given", "status"),
    [
        ({"date_kind": "month", "month": "2027-11"}, 201),
        ({"date_kind": "month"}, 422),
        ({"date_kind": "month", "month": "2027-13"}, 422),
        ({"date_kind": "exact", "start_date": "2027-11-20"}, 201),
        ({"date_kind": "range", "start_date": "2027-11-20"}, 422),
        (
            {
                "date_kind": "range",
                "start_date": "2027-11-20",
                "end_date": "2027-11-19",
            },
            422,
        ),
    ],
)
def test_dates_can_be_as_vague_as_the_family_is(
    someone: People, given: dict[str, str], status: int
) -> None:
    someone("Asha").ask("POST", "/weddings", {**WEDDING, **given}, status)


def test_two_people_editing_at_once(family: Family) -> None:
    body = {**WEDDING, "locations": ["Patna"], "version": 1}
    assert family.asha.ask("PUT", family.path, body)["version"] == 2
    reply = family.ben.ask("PUT", family.path, body, 409)
    assert reply["error"]["details"]["locations"] == ["Patna"]


def test_each_side_has_its_own_answers(family: Family) -> None:
    body = {"tradition": "In our own words", "known_ceremonies": ["Aaa", "Aaa", " "]}
    said = family.ben.ask("PUT", f"{family.path}/traditions/two", body)
    assert said["two"]["known_ceremonies"] == ["Aaa"]
    assert said["one"]["tradition"] == ""
    feed = family.chen.ask("GET", f"{family.path}/activity")
    assert "In our own words" not in str(feed)


def test_only_invited_people_start_a_wedding(
    someone: People, family: Family, monkeypatch: pytest.MonkeyPatch
) -> None:
    class Closed:
        wedding_starters = frozenset({"someone@example.com"})

    monkeypatch.setattr(module, "settings", Closed)
    stranger = someone("Stranger")
    assert not stranger.ask("GET", "/me")["can_start_weddings"]
    stranger.refused("POST", "/weddings", 403, WEDDING)
    family.chen.ask("POST", "/weddings", WEDDING, 201)


def test_links_give_the_role_they_were_made_for(family: Family) -> None:
    members = family.asha.ask("GET", f"{family.path}/members")
    roles = {each["display_name"]: each["role"] for each in members}
    assert roles == {"Asha": "organiser", "Ben": "coordinator", "Chen": "contributor"}


def test_a_preview_says_little(family: Family, someone: People) -> None:
    link = family.asha.ask("POST", f"{family.path}/member-invitations", {}, 201)
    token = {"token": link["token"]}
    shown = someone("Dev").ask("POST", "/member-invitations/preview", token)
    assert shown == {
        "wedding_name": "Mira & Sam",
        "organiser_name": "Asha",
        "role": "contributor",
        "member_count": 3,
    }


def test_links_stop_working(family: Family, someone: People) -> None:
    path = f"{family.path}/member-invitations"
    link = family.asha.ask("POST", path, {}, 201)
    family.asha.ask("DELETE", f"{path}/{link['id']}", status=204)
    dev = someone("Dev")
    token = {"token": link["token"]}
    dev.refused("POST", "/member-invitations/accept", 410, token)
    late = family.asha.ask("POST", path, {}, 201)
    with engine.begin() as db:
        db.execute(
            member_invitations.update()
            .where(member_invitations.c.id == late["id"])
            .values(expires_at=now() - timedelta(days=1))
        )
    dev.refused("POST", "/member-invitations/accept", 410, {"token": late["token"]})
    dev.refused("POST", "/member-invitations/accept", 404, {"token": "x" * 40})


def test_an_emailed_invitation_works_once(family: Family, someone: People) -> None:
    body = {"email": "Uma@Example.com", "role": "coordinator"}
    path = f"{family.path}/member-invitations"
    made = family.asha.ask("POST", f"{path}/email", body, 201)
    assert "token" not in made
    sent = standins.store.outbox[-1]
    assert sent["to"] == "uma@example.com"
    token = {"token": sent["url"].split("#")[1]}
    someone("Uma").ask("POST", "/member-invitations/accept", token)
    someone("Eve").refused("POST", "/member-invitations/accept", 410, token)


def test_a_removed_member_is_out_at_once(family: Family) -> None:
    link = family.asha.ask("POST", f"{family.path}/member-invitations", {}, 201)
    path = f"{family.path}/members/{family.ben.id}"
    family.asha.ask("DELETE", path, status=204)
    family.ben.refused("GET", family.path, 404)
    token = {"token": link["token"]}
    family.ben.refused("POST", "/member-invitations/accept", 403, token)


def test_the_organiser_hands_over_before_leaving(family: Family) -> None:
    family.asha.refused("POST", f"{family.path}/leave", 409)
    body = {"user_id": family.ben.id}
    family.asha.ask("POST", f"{family.path}/handover", body, 204)
    assert family.asha.ask("GET", family.path)["my_role"] == "coordinator"
    family.asha.ask("POST", f"{family.path}/leave", status=204)
    family.asha.refused("GET", family.path, 404)


def test_deleting_an_account(family: Family) -> None:
    assert "Mira & Sam" in family.asha.refused("DELETE", "/me", 409)
    family.chen.ask("DELETE", "/me", status=204)
    family.chen.refused("GET", "/me", 401)
    members = family.asha.ask("GET", f"{family.path}/members")
    assert members[-1]["display_name"] == "Former member"


def test_a_copy_of_my_data(family: Family) -> None:
    body = {"page": "calendar", "text": "Lovely"}
    family.chen.ask("POST", "/feedback", body, 204)
    mine = family.chen.ask("GET", "/me/export")
    assert mine["weddings"][0]["wedding"] == "Mira & Sam"
    assert mine["feedback"][0]["text"] == "Lovely"


def test_the_overview_points_to_the_next_step(family: Family) -> None:
    def step() -> str:
        return family.asha.ask("GET", f"{family.path}/overview")["next_step"]["page"]

    assert step() == "traditions"
    family.ceremony()
    assert step() == "calendar"
    event = family.event(date="2099-01-01")
    assert step() == "preparations"
    task = {"title": "Call the cook", "owners": [family.asha.id], "status": "done"}
    family.asha.ask("POST", f"{family.path}/tasks", task, 201)
    assert step() == "guests"
    family.household("The Example family", [event])
    assert step() == "invitations"
    shown = family.asha.ask("GET", f"{family.path}/overview")
    assert shown["progress"]["tasks_done"] == 1
    assert shown["next_events"][0]["title"] == "Example event"


def test_emails_come_once_an_hour_and_can_be_turned_off(family: Family) -> None:
    def give(title: str) -> None:
        body = {"title": title, "owners": [family.chen.id]}
        family.asha.ask("POST", f"{family.path}/tasks", body, 201)
        with engine.begin() as db:
            earlier = now() - timedelta(minutes=10)
            db.execute(notifications.update().values(created_at=earlier))

    with engine.begin() as db:
        # Leave out what the other tests left behind.
        db.execute(notifications.update().values(read_at=now()))
    give("Buy flowers")
    assert send_due() == 1
    assert standins.store.outbox[-1]["to"] == f"{family.chen.id}@example.com"
    give("Find chairs")
    assert send_due() == 0
    choice = {"muted": [], "email": False}
    family.chen.ask("PUT", "/notifications/preferences", choice)
    with engine.begin() as db:
        long_ago = now() - timedelta(hours=2)
        db.execute(notifications.update().values(emailed_at=None, created_at=long_ago))
    assert send_due() == 0


def test_notifications(family: Family) -> None:
    body = {"text": "The venue is booked"}
    family.ben.ask("POST", f"{family.path}/announcements", body, 204)
    news = family.chen.ask("GET", "/notifications")
    assert news["unread"] == 1
    assert news["notifications"][0]["wedding_name"] == "Mira & Sam"
    family.chen.ask("POST", "/notifications/read", status=204)
    assert family.chen.ask("GET", "/notifications")["unread"] == 0


def test_the_link_secret_is_needed_when_hosted() -> None:
    assert "link_secret" not in repr(settings)
    assert settings.link_secret not in repr(settings)
