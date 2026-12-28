"""The calendar, people, preparations and tasks."""

from backend.tests.conftest import Family


def test_undecided_is_a_fine_answer(family: Family) -> None:
    body = {"title": "Dinner", "time_zone": "Asia/Kolkata"}
    calendar = family.asha.ask("POST", f"{family.path}/events", body, 201)
    assert calendar["events"][0]["date"] is None
    family.asha.ask(
        "POST", f"{family.path}/events", {**body, "status": "confirmed"}, 422
    )


def test_times_are_right_for_a_relative_abroad(family: Family) -> None:
    family.event(start_time="21:00", end_time="01:00", time_zone="Asia/Kolkata")
    shown = family.asha.ask("GET", f"{family.path}/calendar")["events"][0]
    assert shown["starts_at"] == "2027-11-20T15:30:00Z"
    assert shown["ends_at"] == "2027-11-20T19:30:00Z"


def test_overlaps_warn_and_never_stop_you(family: Family) -> None:
    family.event("One", start_time="10:00", end_time="12:00")
    family.event("Two", start_time="06:00", time_zone="Europe/London")
    family.event("Three", start_time="13:00")
    clashes = family.asha.ask("GET", f"{family.path}/calendar")["clashes"]
    assert [each["kind"] for each in clashes] == ["overlap"]
    assert "“One” and “Two”" in clashes[0]["text"]


def test_order_that_breaks_what_the_family_said(family: Family) -> None:
    first, second = family.ceremony("First"), family.ceremony("Second")
    path = f"{family.path}/ceremonies/{second['id']}/after"
    family.asha.ask("PUT", path, {"ceremony_ids": [first["id"]]})
    path = f"{family.path}/ceremonies/{first['id']}/after"
    family.asha.refused("PUT", path, 422, {"ceremony_ids": [second["id"]]})
    family.event("Second", ceremony_id=second["id"], date="2027-11-19")
    family.event("First", ceremony_id=first["id"], date="2027-11-20")
    calendar = family.asha.ask("GET", f"{family.path}/calendar")
    assert calendar["clashes"][0]["kind"] == "order"
    assert calendar["not_placed"] == []


def test_an_advised_date_says_who_and_which_calendar(family: Family) -> None:
    event = family.event()
    body = {
        "advised": "20 November, before noon",
        "advised_by": "Our family priest",
        "calendar": "The one he uses",
        "worked_out_for": "Example town",
        "event_id": event,
    }
    path = f"{family.path}/advised-dates"
    advised = family.asha.ask("POST", path, body, 201)["advised"]
    assert advised[0]["advised_by"] == "Our family priest"
    after = family.asha.ask("DELETE", f"{family.path}/events/{event}")
    assert after["advised"][0]["event_id"] is None


def test_reordering(family: Family) -> None:
    ids = [family.ceremony(name)["id"] for name in ("A", "B", "C")]
    path = f"{family.path}/ceremonies"
    family.ben.ask("PUT", f"{path}/order", {"ceremony_ids": ids[::-1]}, 204)
    assert [each["name"] for each in family.asha.ask("GET", path)] == ["C", "B", "A"]


def test_a_role_is_only_possible_until_confirmed(family: Family) -> None:
    ceremony = family.ceremony()
    body = {"ceremony_id": ceremony["id"], "role": "Welcomes everyone"}
    role = family.asha.ask("POST", f"{family.path}/roles", body, 201)["roles"][0]
    assert role["status"] == "possible"
    path = f"{family.path}/roles/{role['id']}"
    change = {"role": role["role"], "status": "confirmed"}
    family.asha.refused("PUT", path, 422, change)
    person = {"name": "Uma", "relationship": "neighbour"}
    made = family.asha.ask("POST", f"{family.path}/people", person, 201)
    uma = made["people"][0]["id"]
    after = family.asha.ask("PUT", path, {**change, "person_id": uma})
    assert after["roles"][0]["status"] == "confirmed"
    after = family.asha.ask("DELETE", f"{family.path}/people/{uma}")
    assert after["roles"][0]["status"] == "possible"


def test_a_contributor_can_look_after_a_list(family: Family) -> None:
    body = {"ceremony_id": family.ceremony()["id"], "title": "Flowers"}
    item = family.chen.ask("POST", f"{family.path}/items", body, 201)["items"][0]
    path = f"{family.path}/items/{item['id']}"
    after = family.chen.ask("PUT", path, {"title": "Flowers", "done": True})
    assert after["items"][0]["done"]
    assert family.chen.ask("DELETE", path)["items"] == []


def test_tasks(family: Family) -> None:
    path = f"{family.path}/tasks"
    body = {"title": "Book the hall", "owners": [family.chen.id]}
    task = family.asha.ask("POST", path, body, 201)
    assert (
        "Book the hall"
        in family.chen.ask("GET", "/notifications")["notifications"][0]["text"]
    )
    change = {**body, "status": "done", "version": 1}
    assert family.chen.ask("PUT", f"{path}/{task['id']}", change)["status"] == "done"
    reply = family.ben.ask("PUT", f"{path}/{task['id']}", change, 409)
    assert reply["error"]["details"]["version"] == 2
    family.chen.refused("DELETE", f"{path}/{task['id']}", 403)
    outside = {"title": "x", "owners": [family.outsider.id]}
    family.asha.refused("POST", path, 422, outside)
    family.ben.ask("DELETE", f"{path}/{task['id']}", status=204)
    assert family.asha.ask("GET", path) == []
