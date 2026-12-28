"""Asking Wedding Guide for suggestions. A member decides what to use.

What the assistant reads is put together here, from this one wedding. Nothing about a
guest is ever part of it.
"""

import logging
import time
from collections.abc import Callable
from datetime import datetime, timedelta
from typing import Any, Literal

import httpx
import sqlalchemy as sa
from fastapi import APIRouter, BackgroundTasks
from langchain_core.language_models import BaseChatModel
from pydantic import BaseModel, Field

from agent.main import PROMPT_VERSION, Suggestion, openrouter_model, suggest
from agent.schemas import (
    CeremonyDraft,
    ExploreDraft,
    SuggestedDetail,
    TaskDraft,
    WordingDraft,
)
from agent.search import NOTHING, Found, look_up
from backend import sharing
from backend.access import Member, Membership, Planner, mine
from backend.activity import record
from backend.auth import SignedIn
from backend.ceremonies import (
    Ceremony,
    add_ceremony,
    add_detail,
    change_detail,
    read,
)
from backend.config import settings
from backend.db import Db, Row, count, engine, many, new_id, now, one
from backend.errors import Problem, conflict, invalid, not_found
from backend.fields import Words
from backend.tables import (
    ai_drafts,
    ceremonies,
    ceremony_details,
    ceremony_items,
    invitations,
    profiles,
    tasks,
)
from backend.weddings import read_traditions

PER_PERSON = 20
PER_WEDDING = 40
DAY = timedelta(days=1)
GIVE_UP = timedelta(minutes=4)
FAILED = "Wedding Guide couldn't finish this time. Try again, or add things yourself."
Kind = Literal["explore", "ceremony", "tasks", "wording", "translate"]
Language = Literal["en", "hi"]
LANGUAGES = {"en": "English", "hi": "Hindi"}
log = logging.getLogger("axethex")
router = APIRouter()


class Allowance(BaseModel):
    """How many AI requests an account has. No limit means as many as it likes."""

    limit: int | None
    used: int


class NewDraft(BaseModel):
    kind: Kind
    note: Words = ""
    ceremony_id: str | None = None
    # For wording, the language to write in. For a translation, the one to make.
    language: Language = "en"
    search: bool = False


class Page(BaseModel):
    title: str
    url: str


class Draft(BaseModel):
    id: str
    kind: Kind
    ceremony_id: str | None
    # For wording and translations, the language that it's in.
    language: Language
    status: Literal["pending", "ready", "failed"]
    error: str
    created_at: datetime
    # Places in the list of ceremonies that somebody has already decided on.
    decided: list[int] = []
    pages: list[Page] = []
    explore: ExploreDraft | None = None
    ceremony: CeremonyDraft | None = None
    tasks: TaskDraft | None = None
    wording: WordingDraft | None = None
    translate: WordingDraft | None = None


class CeremonyChoice(BaseModel):
    index: int = Field(ge=0, le=50)
    include: bool


def chat_model() -> BaseChatModel:
    """Return the model that writes suggestions."""
    return openrouter_model(
        settings.model, settings.openrouter_url, settings.openrouter_key
    )


def search_client() -> httpx.Client:
    """Return a client for web searches."""
    return httpx.Client(
        base_url=settings.openrouter_url,
        headers={"Authorization": f"Bearer {settings.openrouter_key}"},
        timeout=90,
    )


def _draft(row: Row) -> Draft:
    late = row["status"] == "pending" and now() - row["created_at"] > GIVE_UP
    values: dict[str, Any] = {**row}
    if late:
        values |= {"status": "failed", "error": FAILED}
    if row["status"] == "ready":
        result = row["result"]
        values[row["kind"]] = _content(row)
        values["decided"] = result.get("decided", [])
        values["pages"] = [
            {"url": url, "title": title}
            for url, title in result.get("pages", {}).items()
        ]
    return Draft.model_validate(values)


def _content(row: Row) -> Any:
    kinds = {"explore": ExploreDraft, "ceremony": CeremonyDraft, "tasks": TaskDraft}
    words = {
        key: value
        for key, value in row["result"].items()
        if key not in ("pages", "decided")
    }
    # It was checked when it was saved. Checks may have left a list empty since.
    return (
        kinds.get(row["kind"], WordingDraft)
        .model_construct(**words)
        .model_dump(warnings=False)
    )


def _allowance(db: sa.Connection, user_id: str) -> Allowance:
    """Count someone's requests. One that failed, or never finished, is free."""
    used = count(
        db,
        ai_drafts,
        ai_drafts.c.requested_by == user_id,
        ai_drafts.c.status != "failed",
        sa.or_(
            ai_drafts.c.status != "pending",
            ai_drafts.c.created_at > now() - GIVE_UP,
        ),
    )
    return Allowance(limit=settings.ai_requests_per_account, used=used)


def _check_allowance(db: sa.Connection, user_id: str) -> None:
    """Refuse a request over the account's limit."""
    # Locking the profile makes two requests at once take turns.
    db.execute(
        sa.select(profiles.c.user_id)
        .where(profiles.c.user_id == user_id)
        .with_for_update()
    )
    own = _allowance(db, user_id)
    if own.limit is not None and own.used >= own.limit:
        message = (
            f"You've used all {own.limit} of your AI requests. "
            "You can still add things yourself."
        )
        raise Problem(429, "ai_allowance", message)


def _check_limits(db: sa.Connection, me: Membership) -> None:
    """Refuse too many requests in a day. This also counts the ones that failed."""
    recent = many(
        db,
        sa.select(ai_drafts.c.requested_by, ai_drafts.c.created_at)
        .where(
            ai_drafts.c.created_at > now() - DAY,
            sa.or_(
                ai_drafts.c.wedding_id == me.wedding_id,
                ai_drafts.c.requested_by == me.user_id,
            ),
        )
        .order_by(ai_drafts.c.created_at),
    )
    own = [row for row in recent if row["requested_by"] == me.user_id]
    for rows, most, who in (
        (own, PER_PERSON, "You've"),
        (recent, PER_WEDDING, "Your family has"),
    ):
        if len(rows) >= most:
            again = rows[len(rows) - most]["created_at"] + DAY
            message = (
                f"{who} used today's AI suggestions. You can still add things yourself."
            )
            raise Problem(429, "ai_limit", message, {"again_at": again})


def _plan(known: list[Ceremony]) -> list[dict[str, Any]]:
    """Return the ceremonies as the assistant reads them, without who said what."""
    return [
        {
            "name": each.name,
            "side": each.side,
            "set_aside": each.status == "skipped",
            "confirmed": [
                {"kind": detail.kind, "text": detail.text}
                for detail in each.details
                if detail.state == "confirmed"
            ],
            "open_questions": [
                detail.question
                for detail in each.details
                if detail.state == "to_confirm"
            ],
        }
        for each in known
    ]


def _wedding_facts(me: Membership) -> dict[str, Any]:
    wedding = me.wedding
    when = wedding["month"] or wedding["start_date"] or "undecided"
    days = 0
    if wedding["start_date"] and wedding["end_date"]:
        days = (wedding["end_date"] - wedding["start_date"]).days + 1
    return {
        "when": when,
        "days": days or "undecided",
        "where": wedding["locations"],
        "languages": wedding["languages"],
        "expected_guests": wedding["expected_guests"],
    }


def _context(db: sa.Connection, me: Membership, new: NewDraft) -> dict[str, Any]:
    """Return what the assistant may read for one kind of request."""
    if new.kind in ("wording", "translate"):
        return _invitation_context(db, me, new)
    known = read(db, me.wedding_id)
    if new.kind == "tasks":
        titles = sa.select(tasks.c.title).where(tasks.c.wedding_id == me.wedding_id)
        items = sa.select(ceremony_items.c.title, ceremony_items.c.kind).where(
            ceremony_items.c.wedding_id == me.wedding_id
        )
        return {
            "wedding": _wedding_facts(me),
            "ceremonies": _plan([each for each in known if each.status == "included"]),
            "tasks_already": [*db.scalars(titles)],
            "things_needed": many(db, items),
        }
    context = {
        "wedding": _wedding_facts(me),
        "traditions": read_traditions(db, me.wedding_id).model_dump(),
        "ceremonies_already": _plan(known),
    }
    if new.kind == "ceremony":
        chosen = [each for each in known if each.id == new.ceremony_id]
        if not chosen:
            raise not_found("ceremony")
        context["this_ceremony"] = _plan(chosen)[0]
    return context


def _invitation_context(
    db: sa.Connection, me: Membership, new: NewDraft
) -> dict[str, Any]:
    context: dict[str, Any] = {
        "couple": [me.wedding["partner_one"], me.wedding["partner_two"]],
        "language": LANGUAGES[new.language],
    }
    if new.kind == "wording":
        events = sharing.event_rows(db, me.wedding_id)
        return {**context, "events": [event["title"] for event in events]}
    row = one(
        db, sa.select(invitations).where(invitations.c.wedding_id == me.wedding_id)
    )
    source = "en" if new.language == "hi" else "hi"
    if not row or not row[f"message_{source}"]:
        raise invalid(f"Write the {LANGUAGES[source]} words first, and save them.")
    return {
        **context,
        "heading": row[f"heading_{source}"],
        "message": row[f"message_{source}"],
    }


def _topics(db: sa.Connection, me: Membership, new: NewDraft) -> list[str]:
    """Return what to search the web for: only places, traditions and ceremonies."""
    if not new.search or new.kind not in ("explore", "ceremony"):
        return []
    found = []
    for side in read_traditions(db, me.wedding_id).model_dump().values():
        place = [side[key] for key in ("district", "state", "country") if side[key]]
        named = [side["tradition"], ", ".join(place)]
        found.append(" ".join(each for each in named if each))
        if new.kind == "explore":
            found += side["known_ceremonies"]
    if new.kind == "ceremony":
        chosen = read(db, me.wedding_id, ceremonies.c.id == new.ceremony_id)
        found = [each.name for each in chosen] + found
    return list(dict.fromkeys(each for each in found if each))


def run(draft_id: str, ask: Callable[[], Suggestion]) -> None:
    """Ask the model, and save what happened."""
    started = time.monotonic()
    values: dict[str, Any]
    try:
        made = ask()
        values = {
            "status": "ready",
            "result": made.result,
            "tokens_in": made.tokens_in,
            "tokens_out": made.tokens_out,
            "cost_usd": made.cost_usd,
        }
    except Exception as error:
        # Anything can go wrong with a model. The family can always carry on by hand.
        # Only the kind of error is logged, because its text can quote the family.
        log.warning("ai draft failed", extra={"reason": type(error).__name__})
        values = {"status": "failed", "error": FAILED}
    values["milliseconds"] = int((time.monotonic() - started) * 1000)
    with engine.begin() as db:
        db.execute(
            ai_drafts.update()
            .where(ai_drafts.c.id == draft_id, ai_drafts.c.status == "pending")
            .values(**values)
        )


def _search(topics: list[str]) -> Found:
    """Search the web, or carry on without it."""
    if not topics:
        return NOTHING
    try:
        with search_client() as client:
            return look_up(topics, client, settings.model)
    except (httpx.HTTPError, KeyError, ValueError) as error:
        log.warning("search failed", extra={"reason": type(error).__name__})
        return NOTHING


def _write(
    draft_id: str, new: NewDraft, context: dict[str, Any], topics: list[str]
) -> None:
    """Run the assistant. This runs after the reply is sent."""
    run(
        draft_id,
        lambda: suggest(new.kind, context, new.note, chat_model(), _search(topics)),
    )


@router.get("/me/ai-allowance")
def get_ai_allowance(user: SignedIn, db: Db) -> Allowance:
    """Get how many AI requests you have, and how many you've used."""
    return _allowance(db, user.id)


@router.post("/weddings/{wedding_id}/ai/drafts", status_code=202)
def request_draft(
    new: NewDraft, me: Planner, db: Db, background: BackgroundTasks
) -> Draft:
    """Ask Wedding Guide for suggestions. They change nothing in the wedding."""
    context = _context(db, me, new)
    topics = _topics(db, me, new)
    if settings.ai_requests_per_account is not None:
        _check_allowance(db, me.user_id)
        _check_limits(db, me)
    values = {
        "id": new_id(),
        "kind": new.kind,
        "ceremony_id": new.ceremony_id if new.kind == "ceremony" else None,
        "language": new.language,
        "status": "pending",
        "error": "",
        "created_at": now(),
    }
    db.execute(
        ai_drafts.insert().values(
            wedding_id=me.wedding_id,
            requested_by=me.user_id,
            model=settings.model,
            prompt_version=PROMPT_VERSION,
            **values,
        )
    )
    background.add_task(_write, values["id"], new, context, topics)
    return Draft.model_validate(values)


@router.get("/weddings/{wedding_id}/ai/drafts")
def list_drafts(me: Member, db: Db) -> list[Draft]:
    """List the suggestions you've asked for and not cleared."""
    rows = many(
        db,
        sa.select(ai_drafts)
        .where(
            ai_drafts.c.wedding_id == me.wedding_id,
            ai_drafts.c.requested_by == me.user_id,
            ai_drafts.c.status != "cleared",
        )
        .order_by(ai_drafts.c.created_at.desc())
        .limit(10),
    )
    return [_draft(row) for row in rows]


def _own_draft(db: sa.Connection, me: Membership, draft_id: str) -> Row:
    row = mine(db, me, ai_drafts, draft_id, "suggestion")
    if row["requested_by"] != me.user_id or row["status"] == "cleared":
        raise not_found("suggestion")
    return row


@router.delete("/weddings/{wedding_id}/ai/drafts/{draft_id}", status_code=204)
def clear_draft(draft_id: str, me: Member, db: Db) -> None:
    """Clear suggestions you've finished with. This also deletes their text."""
    _own_draft(db, me, draft_id)
    db.execute(
        ai_drafts.update()
        .where(ai_drafts.c.id == draft_id)
        .values(status="cleared", result=None)
    )


def _detail_values(detail: dict[str, Any], pages: dict[str, str]) -> dict[str, Any]:
    checked = SuggestedDetail.model_validate(detail)
    return {
        **checked.model_dump(),
        "links": [
            {"url": url, "title": pages[url]} for url in checked.links if url in pages
        ],
    }


@router.post("/weddings/{wedding_id}/ai/drafts/{draft_id}/ceremonies")
def choose_suggested_ceremony(
    draft_id: str, choice: CeremonyChoice, me: Planner, db: Db
) -> list[Ceremony]:
    """Include a suggested ceremony, or set it aside. Its details stay unconfirmed."""
    row = _own_draft(db, me, draft_id)
    result = row["result"] or {}
    suggested = result.get("ceremonies", [])
    if row["kind"] != "explore" or choice.index >= len(suggested):
        raise not_found("suggestion")
    decided = result.get("decided", [])
    if choice.index in decided:
        raise conflict("You've already decided about this one.")
    chosen = suggested[choice.index]
    known = read(db, me.wedding_id)
    if chosen["name"].casefold() in {each.name.casefold() for each in known}:
        raise conflict(f"“{chosen['name']}” is already in your plan.")
    values = {key: chosen[key] for key in ("name", "other_names", "side", "why")}
    values["status"] = "included" if choice.include else "skipped"
    ceremony_id = add_ceremony(db, me, values, "ai")
    for detail in chosen["details"]:
        made = _detail_values(detail, result.get("pages", {}))
        add_detail(db, me, ceremony_id, made)
    db.execute(
        ai_drafts.update()
        .where(ai_drafts.c.id == draft_id)
        .values(result={**result, "decided": [*decided, choice.index]})
    )
    done = "included" if choice.include else "set aside"
    record(db, me, "traditions", f"{done} “{chosen['name']}”")
    return read(db, me.wedding_id)


@router.post("/weddings/{wedding_id}/ai/drafts/{draft_id}/details")
def use_suggested_details(draft_id: str, me: Planner, db: Db) -> list[Ceremony]:
    """Add suggested details to their ceremony. Confirmed ones are never replaced."""
    row = _own_draft(db, me, draft_id)
    ceremony_id = row["ceremony_id"]
    if row["kind"] != "ceremony" or row["status"] != "ready" or not ceremony_id:
        raise not_found("suggestion")
    ceremony = read(db, me.wedding_id, ceremonies.c.id == ceremony_id)[0]
    waiting = {
        detail.kind: detail.id
        for detail in ceremony.details
        if detail.state != "confirmed"
    }
    for detail in row["result"]["details"]:
        values = _detail_values(detail, row["result"].get("pages", {}))
        replaced = waiting.pop(values["kind"], None)
        if replaced:
            old = mine(db, me, ceremony_details, replaced, "detail")
            change_detail(db, me, old, old["version"], values)
        else:
            add_detail(db, me, ceremony_id, values)
    db.execute(
        ai_drafts.update()
        .where(ai_drafts.c.id == draft_id)
        .values(status="cleared", result=None)
    )
    record(db, me, "traditions", f"added suggestions to “{ceremony.name}”")
    return read(db, me.wedding_id)
