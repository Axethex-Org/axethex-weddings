"""Ceremonies, what AI suggests, and what elders say."""

from typing import Any

import pytest
import sqlalchemy as sa

from backend import ai_assistant
from backend.db import engine
from backend.tables import ai_drafts, suggestion_reports
from backend.tests.conftest import Family, Someone
from standins import answers
from standins import main as standins


def _ask(family: Family, kind: str = "explore", **more: Any) -> dict[str, Any]:
    body = {"kind": kind, **more}
    made = family.asha.ask("POST", f"{family.path}/ai/drafts", body, 202)
    drafts = family.asha.ask("GET", f"{family.path}/ai/drafts")
    return next(each for each in drafts if each["id"] == made["id"])


def _choose(family: Family, draft: str, index: int, include: bool = True) -> Any:
    path = f"{family.path}/ai/drafts/{draft}/ceremonies"
    return family.asha.ask("POST", path, {"index": index, "include": include})


def test_exploring_changes_nothing_by_itself(family: Family) -> None:
    draft = _ask(family)
    assert draft["status"] == "ready"
    assert len(draft["explore"]["ceremonies"]) == 3
    assert family.asha.ask("GET", f"{family.path}/ceremonies") == []


def test_what_the_family_asks_for_changes_the_result(family: Family) -> None:
    draft = _ask(family, note="Something small, please")
    assert len(draft["explore"]["ceremonies"]) == 1


def test_a_name_nobody_knows_becomes_a_question(family: Family) -> None:
    body = {"known_ceremonies": ["Zindlewick"]}
    family.asha.ask("PUT", f"{family.path}/traditions/one", body)
    draft = _ask(family)
    first = _choose(family, draft["id"], 0)[0]
    assert first["name"] == "Zindlewick"
    assert {each["state"] for each in first["details"]} == {"to_confirm"}
    assert all(each["question"] for each in first["details"])
    assert not any(each["text"] for each in first["details"])


def test_only_pages_the_search_found_are_linked(family: Family) -> None:
    draft = _ask(family, search=True)
    # There's nothing to search for until the family says something.
    assert draft["pages"] == []
    body = {"district": "Example district", "tradition": "Example tradition"}
    family.asha.ask("PUT", f"{family.path}/traditions/one", body)
    draft = _ask(family, search=True)
    found = _choose(family, draft["id"], 0)[0]["details"][0]
    assert [each["url"] for each in found["links"]] == [answers.PAGE]
    without = _ask(family, search=False)["explore"]["ceremonies"][0]["details"][0]
    assert without["links"] == []


def test_a_person_confirms_and_ai_never_replaces_it(family: Family) -> None:
    draft = _ask(family)
    ceremony = _choose(family, draft["id"], 0)[0]
    path = f"{family.path}/ceremonies/{ceremony['id']}"
    food = {"kind": "food", "text": "Grandmother's rice"}
    family.asha.ask("POST", f"{path}/details", food, 201)
    more = _ask(family, "ceremony", ceremony_id=ceremony["id"])
    used = family.asha.ask("POST", f"{family.path}/ai/drafts/{more['id']}/details")
    foods = [each for each in used[0]["details"] if each["kind"] == "food"]
    assert [each["state"] for each in foods] == ["confirmed", "suggestion"]
    assert foods[0]["text"] == "Grandmother's rice"
    assert foods[0]["confirmed_by"] == family.asha.id


def test_confirming_and_answering(family: Family) -> None:
    ceremony = _choose(family, _ask(family)["id"], 0)[0]
    path = f"{family.path}/ceremonies/{ceremony['id']}/details"
    meaning = next(each for each in ceremony["details"] if each["kind"] == "meaning")
    question = next(each for each in ceremony["details"] if each["question"])
    assert meaning["state"] == "suggestion"
    confirm = {"version": 1}
    after = family.ben.ask("POST", f"{path}/{meaning['id']}/confirm", confirm)
    states = {each["id"]: each["state"] for each in after["details"]}
    assert states[meaning["id"]] == "confirmed"
    family.ben.refused("POST", f"{path}/{question['id']}/confirm", 422, confirm)
    answer = {"text": "At my aunt's house", "told_by": "Aunt Uma", "version": 1}
    after = family.ben.ask("PUT", f"{path}/{question['id']}", answer)
    answered = next(each for each in after["details"] if each["id"] == question["id"])
    assert answered["state"] == "confirmed"
    assert answered["told_by"] == "Aunt Uma"
    assert answered["question"] == ""
    before = family.chen.ask("GET", f"{path}/{question['id']}/versions")
    assert before[0]["question"] == question["question"]
    family.asha.refused("PUT", f"{path}/{question['id']}", 409, answer)


def test_setting_aside_gives_no_warning_and_can_be_undone(family: Family) -> None:
    draft = _ask(family)
    skipped = _choose(family, draft["id"], 0, include=False)[0]
    assert skipped["status"] == "skipped"
    path = f"{family.path}/ai/drafts/{draft['id']}/ceremonies"
    family.asha.refused("POST", path, 409, {"index": 0, "include": True})
    body = {"name": skipped["name"], "status": "included", "version": 1}
    path = f"{family.path}/ceremonies/{skipped['id']}"
    assert family.asha.ask("PUT", path, body)["status"] == "included"


def test_a_second_request_leaves_out_what_is_there(family: Family) -> None:
    _choose(family, _ask(family)["id"], 0)
    again = _ask(family)["explore"]["ceremonies"]
    assert [each["name"] for each in again] == [
        "Example ceremony B",
        "Example ceremony C",
    ]


def test_everything_works_with_ai_off(family: Family) -> None:
    standins.mode["openrouter"] = "down"
    draft = _ask(family)
    assert draft["status"] == "failed"
    assert "add things yourself" in draft["error"]
    ceremony = family.ceremony("Our own ceremony")
    note = {"kind": "meaning", "text": "We light a lamp together"}
    path = f"{family.path}/ceremonies/{ceremony['id']}/details"
    made = family.chen.ask("POST", path, note, 201)
    assert made["details"][0]["state"] == "confirmed"


def test_a_failed_search_does_not_stop_the_suggestions(
    family: Family, monkeypatch: pytest.MonkeyPatch
) -> None:
    def broken() -> None:
        raise ValueError

    monkeypatch.setattr(ai_assistant, "search_client", broken)
    body = {"country": "Example country"}
    family.asha.ask("PUT", f"{family.path}/traditions/one", body)
    assert _ask(family, search=True)["status"] == "ready"


def test_nothing_about_guests_reaches_the_model(
    family: Family, monkeypatch: pytest.MonkeyPatch
) -> None:
    event = family.event()
    family.household("The Secret family", [event], phone="+919876543210")
    family.write_invitation()
    ceremony = family.ceremony()
    seen: list[str] = []
    real = answers.answer

    def spy(body: dict[str, Any]) -> dict[str, Any]:
        seen.append(str(body))
        return real(body)

    monkeypatch.setattr(standins, "answer", spy)
    _ask(family)
    _ask(family, "ceremony", ceremony_id=ceremony["id"])
    _ask(family, "tasks")
    _ask(family, "wording")
    _ask(family, "translate", language="hi")
    assert len(seen) == 5
    assert "Secret" not in str(seen)
    assert "98765" not in str(seen)


def test_the_search_gets_no_names_or_family_words(family: Family) -> None:
    body = {
        "district": "Example district",
        "known_ceremonies": ["Zindlewick"],
        "customs": "Grandmother Kamala always sang",
    }
    family.asha.ask("PUT", f"{family.path}/traditions/one", body)
    new = ai_assistant.NewDraft(kind="explore", note="For Kamala", search=True)
    with engine.begin() as db:
        me = ai_assistant.Membership(
            user_id=family.asha.id, role="organiser", wedding={"id": family.wedding}
        )
        topics = ai_assistant._topics(db, me, new)  # noqa: SLF001
    assert topics == ["Example district", "Zindlewick"]


def test_each_account_has_an_allowance(
    family: Family, monkeypatch: pytest.MonkeyPatch
) -> None:
    class Limited:
        ai_requests_per_account = 1
        model = "test/model"

    monkeypatch.setattr(ai_assistant, "settings", Limited)
    _ask(family, "tasks")
    path = f"{family.path}/ai/drafts"
    reply = family.asha.ask("POST", path, {"kind": "tasks"}, 429)
    assert reply["error"]["code"] == "ai_allowance"
    assert family.asha.ask("GET", "/me/ai-allowance") == {"limit": 1, "used": 1}


def test_a_draft_belongs_to_whoever_asked(family: Family) -> None:
    draft = _ask(family)
    assert family.ben.ask("GET", f"{family.path}/ai/drafts") == []
    path = f"{family.path}/ai/drafts/{draft['id']}"
    family.ben.refused("DELETE", path, 404)
    family.asha.ask("DELETE", path, status=204)
    with engine.begin() as db:
        kept = db.execute(
            sa.select(ai_drafts.c.result, ai_drafts.c.tokens_in).where(
                ai_drafts.c.id == draft["id"]
            )
        ).one()
    assert kept.result is None
    assert kept.tokens_in > 0


def test_reporting_a_suggestion(family: Family) -> None:
    ceremony = _choose(family, _ask(family)["id"], 0)[0]
    body = {"reason": "hurtful", "words": "Please don't say this"}
    path = f"{family.path}/ceremonies/{ceremony['id']}/report"
    family.chen.ask("POST", path, body, 204)
    with engine.begin() as db:
        kept = db.execute(
            sa.select(suggestion_reports.c.about).where(
                suggestion_reports.c.wedding_id == family.wedding
            )
        ).one()
    assert ceremony["name"] in kept.about
    own = family.ceremony("Ours")
    family.chen.refused(
        "POST", f"{family.path}/ceremonies/{own['id']}/report", 422, body
    )


def test_deleting_a_ceremony_keeps_its_events_and_tasks(family: Family) -> None:
    ceremony = _choose(family, _ask(family)["id"], 0)[0]
    _ask(family, "ceremony", ceremony_id=ceremony["id"])
    family.event(ceremony_id=ceremony["id"])
    task = {"title": "Call", "ceremony_id": ceremony["id"]}
    family.asha.ask("POST", f"{family.path}/tasks", task, 201)
    path = f"{family.path}/ceremonies/{ceremony['id']}"
    family.asha.ask("DELETE", path, status=204)
    assert family.asha.ask("GET", f"{family.path}/tasks")[0]["ceremony_id"] is None
    assert len(family.asha.ask("GET", f"{family.path}/calendar")["events"]) == 1


# Elders


def _request(family: Family, *ceremonies: str, name: str = "Nani") -> dict[str, Any]:
    body = {"reviewer_name": name, "language": "hi", "ceremony_ids": [*ceremonies]}
    return family.asha.ask("POST", f"{family.path}/review-requests", body, 201)


def _nobody() -> Someone:
    """Someone with a link and no account."""
    person = Someone("Nobody")
    person.client.headers.pop("Authorization")
    return person


def test_a_reviewer_sees_only_what_they_were_asked(family: Family) -> None:
    asked, other = family.ceremony("Asked"), family.ceremony("Other")
    family.household("The Secret family", [family.event()])
    link = _request(family, asked["id"])
    page = _nobody().ask("POST", "/reviews/open", {"token": link["token"]})
    assert [each["name"] for each in page["ceremonies"]] == ["Asked"]
    assert set(page) == {"wedding_name", "reviewer_name", "language", "ceremonies"}
    body = {"token": link["token"], "ceremony_id": other["id"], "answer": "confirm"}
    _nobody().refused("POST", "/reviews/answer", 404, body)


def test_a_review_changes_nothing_until_it_is_accepted(family: Family) -> None:
    ceremony = family.ceremony()
    link = _request(family, ceremony["id"])
    answer = {
        "token": link["token"],
        "ceremony_id": ceremony["id"],
        "answer": "different",
        "how_done": "We do it in the evening",
        "may_name": True,
    }
    _nobody().ask("POST", "/reviews/answer", {**answer, "how_done": "Typo"}, 204)
    _nobody().ask("POST", "/reviews/answer", answer, 204)
    said = family.chen.ask("GET", f"{family.path}/reviews")
    assert [each["how_done"] for each in said] == ["We do it in the evening"]
    assert family.asha.ask("GET", f"{family.path}/ceremonies")[0]["details"] == []
    assert family.asha.ask("GET", "/notifications")["notifications"][0]["kind"] == (
        "traditions"
    )
    choice = {"accept": True, "kind": "timing", "text": "In the evening"}
    path = f"{family.path}/reviews/{said[0]['id']}/decision"
    detail = family.ben.ask("POST", path, choice)[0]["details"][0]
    assert detail["state"] == "confirmed"
    assert detail["told_by"] == "Nani"


def test_two_elders_who_disagree_are_both_kept(family: Family) -> None:
    ceremony = family.ceremony()
    for name, words in (("Nani", "At dawn"), ("Mama", "At night")):
        link = _request(family, ceremony["id"], name=name)
        body = {
            "token": link["token"],
            "ceremony_id": ceremony["id"],
            "answer": "different",
            "how_done": words,
        }
        _nobody().ask("POST", "/reviews/answer", body, 204)
    said = family.asha.ask("GET", f"{family.path}/reviews")
    assert {each["reviewer_name"] for each in said} == {"Nani", "Mama"}
    path = f"{family.path}/reviews/{said[0]['id']}/decision"
    family.asha.ask("POST", path, {"accept": False})
    states = {
        each["status"] for each in family.asha.ask("GET", f"{family.path}/reviews")
    }
    assert states == {"waiting", "set_aside"}


def test_a_reviewer_is_named_only_if_they_agree(family: Family) -> None:
    ceremony = family.ceremony()
    path = f"{family.path}/ceremonies/{ceremony['id']}/reviews"
    body = {"reviewer_name": "Dadi", "answer": "different", "how_done": "With songs"}
    review = family.chen.ask("POST", path, body, 201)
    assert review["recorded_by"] == family.chen.id
    path = f"{family.path}/reviews/{review['id']}/decision"
    choice = {"accept": True, "kind": "music", "text": "With songs"}
    detail = family.asha.ask("POST", path, choice)[0]["details"][0]
    assert detail["told_by"] == ""


def test_a_review_link_can_be_turned_off(family: Family) -> None:
    link = _request(family, family.ceremony()["id"])
    path = f"{family.path}/review-requests/{link['id']}"
    family.asha.ask("DELETE", path, status=204)
    _nobody().refused("POST", "/reviews/open", 410, {"token": link["token"]})
    listed = family.asha.ask("GET", f"{family.path}/review-requests")
    assert "token" not in listed[0]


def test_combining_moves_everything_and_loses_nothing(family: Family) -> None:
    one, two = family.ceremony("Example A"), family.ceremony("Example B")
    first, second = (f"{family.path}/ceremonies/{each['id']}" for each in (one, two))
    ask = family.asha.ask
    ask("POST", f"{first}/details", {"kind": "food", "text": "Sweet rice."}, 201)
    ask("POST", f"{first}/reviews", {"reviewer_name": "Nani", "answer": "confirm"}, 201)
    role = {"ceremony_id": one["id"], "role": "Tells the story"}
    ask("POST", f"{family.path}/roles", role, 201)
    family.event("The day", ceremony_id=one["id"])
    ask("PUT", f"{second}/after", {"ceremony_ids": [one["id"]]})
    made = ask("POST", f"{first}/combine", {"into": two["id"]})
    assert (made["name"], made["other_names"]) == ("Example B", ["Example A"])
    assert [each["text"] for each in made["details"]] == ["Sweet rice."]
    assert made["after"] == []
    assert len(ask("GET", f"{family.path}/ceremonies")) == 1
    calendar = ask("GET", f"{family.path}/calendar")
    assert calendar["events"][0]["ceremony_id"] == two["id"]
    assert ask("GET", f"{family.path}/reviews")[0]["ceremony_id"] == two["id"]
    roles = ask("GET", f"{family.path}/preparations")["roles"]
    assert roles[0]["ceremony_id"] == two["id"]
    family.asha.refused("POST", f"{second}/combine", 409, {"into": two["id"]})
