"""Replies from guests, through a link of their own or typed in by the family."""

import datetime as dt
from typing import Any, Literal
from zoneinfo import ZoneInfo

import sqlalchemy as sa
from fastapi import APIRouter, Request
from pydantic import BaseModel, Field

from backend import sharing
from backend.access import Member, Planner, mine
from backend.activity import log_event, planners, record, send
from backend.db import Db, Row, many, now, one
from backend.errors import Problem, invalid, not_found
from backend.fields import Words
from backend.limits import client_ip, limit
from backend.links import Secret, hashed
from backend.tables import households, rsvp_answers, rsvps, weddings

# A link stops working this long after the last event, or after it was made if
# nothing has a date yet.
AFTER_LAST_EVENT = dt.timedelta(days=30)
WITHOUT_DATES = dt.timedelta(days=400)
Said = Literal["yes", "no", "maybe"]
router = APIRouter()


class Answer(BaseModel):
    event_id: str
    answer: Said
    attending: int = Field(default=0, ge=0, le=200)


class NewReply(BaseModel):
    answers: list[Answer] = Field(min_length=1, max_length=100)
    dietary: Words = ""
    access_needs: Words = ""
    note: Words = ""


class Reply(NewReply):
    answers: list[Answer]
    entered_by: str | None
    replied_at: dt.datetime


class GuestToken(BaseModel):
    token: Secret


class GuestReply(NewReply):
    token: Secret


class InvitationWords(BaseModel):
    design: Literal["garland", "arch", "lanterns", "simple"]
    colour: Literal["rose", "marigold", "leaf", "ink"]
    language: Literal["en", "hi", "both"]
    heading_en: str
    message_en: str
    heading_hi: str
    message_hi: str
    hosts: str
    reply_by: dt.date | None


class InvitedEvent(BaseModel):
    id: str
    title: str
    date: dt.date | None
    start_time: dt.time | None
    end_time: dt.time | None
    place: str
    address: str
    time_zone: str


class GuestPage(BaseModel):
    """One household's invitation. It never mentions another household."""

    partner_one: str
    partner_two: str
    household_name: str
    household_size: int
    language: Literal["en", "hi"]
    words: InvitationWords
    events: list[InvitedEvent]
    can_reply: bool
    reply: Reply | None


class EventTotal(BaseModel):
    event_id: str
    title: str
    date: dt.date | None
    invited: int = Field(description="Households invited")
    yes: int
    no: int
    maybe: int
    waiting: int
    attending: int = Field(description="People who said yes")


class Totals(BaseModel):
    """Counts only, so that everyone in the wedding may see them."""

    events: list[EventTotal]
    households: int
    replied: int
    with_dietary: int
    with_access_needs: int


def replies(db: sa.Connection, wedding_id: str) -> dict[str, Reply]:
    """Return each household's reply."""
    rows = many(db, sa.select(rsvps).where(rsvps.c.wedding_id == wedding_id))
    answers: dict[str, list[Row]] = {row["household_id"]: [] for row in rows}
    for answer in many(
        db,
        sa.select(rsvp_answers)
        .join(rsvps, _same_household())
        .where(rsvps.c.wedding_id == wedding_id),
    ):
        answers[answer["household_id"]].append(answer)
    return {
        row["household_id"]: Reply.model_validate(
            {**row, "answers": answers[row["household_id"]]}
        )
        for row in rows
    }


def _same_household() -> sa.ColumnElement[bool]:
    return rsvps.c.household_id == rsvp_answers.c.household_id


def page(  # noqa: PLR0913
    content: dict[str, Any],
    household: Row,
    event_ids: list[str],
    *,
    known: set[str],
    today: dt.date,
    reply: Reply | None = None,
) -> GuestPage:
    """Return what one household sees of an approved invitation."""
    closes = content["words"]["reply_by"]
    return GuestPage.model_validate(
        {
            "partner_one": content["couple"][0],
            "partner_two": content["couple"][1],
            "household_name": household["name"],
            "household_size": household["adults"] + household["children"],
            "language": household["language"],
            "words": content["words"],
            "events": [
                {"id": each, **content["events"][each]}
                for each in event_ids
                if each in known
            ],
            "can_reply": not closes or today <= dt.date.fromisoformat(closes),
            "reply": reply,
        }
    )


def _today(wedding: Row) -> dt.date:
    return dt.datetime.now(ZoneInfo(wedding["time_zone"])).date()


def _expired(household: Row, events: list[Row]) -> bool:
    dates = [row["date"] for row in events if row["date"]]
    if dates:
        return now().date() > max(dates) + AFTER_LAST_EVENT
    return now() > household["link_made_at"] + WITHOUT_DATES


def _open(
    db: sa.Connection, token: str, *, change: bool = False
) -> tuple[Row, Row, GuestPage]:
    """Return the household and wedding that a link opens, and the page it shows.

    A change waits for any other change to the same wedding.
    """
    household = one(
        db, sa.select(households).where(households.c.link_hash == hashed(token))
    )
    query = sa.select(weddings).where(
        weddings.c.id == (household["wedding_id"] if household else None),
        weddings.c.deleted_at.is_(None),
    )
    wedding = one(db, query.with_for_update() if change else query)
    if not household or not wedding:
        raise Problem(404, "bad_link", "This link isn't right.")
    if household["link_revoked_at"]:
        raise Problem(410, "link_revoked", "This link has been turned off.")
    events = sharing.event_rows(db, wedding["id"])
    if _expired(household, events):
        raise Problem(410, "link_expired", "This link has expired.")
    approval = sharing.latest_approval(db, wedding["id"])
    if not approval or household["id"] not in approval["content"]["invited"]:
        raise Problem(404, "not_ready", "This invitation isn't ready yet.")
    shown = page(
        approval["content"],
        household,
        approval["content"]["invited"][household["id"]],
        known={row["id"] for row in events},
        today=_today(wedding),
        reply=replies(db, wedding["id"]).get(household["id"]),
    )
    return household, wedding, shown


@router.post("/rsvp/open")
def open_guest_invitation(link: GuestToken, request: Request, db: Db) -> GuestPage:
    """See your invitation and your reply. This needs no account."""
    limit("guest-page", client_ip(request), 60, 60)
    return _open(db, link.token)[2]


@router.post("/rsvp/reply")
def reply_to_invitation(new: GuestReply, request: Request, db: Db) -> GuestPage:
    """Reply for your household, or change your reply until it closes."""
    limit("guest-page", client_ip(request), 60, 60)
    household, wedding, shown = _open(db, new.token, change=True)
    if not shown.can_reply:
        raise Problem(
            409, "replies_closed", "Replies have closed. Please call the family."
        )
    if any(each.attending > shown.household_size for each in new.answers):
        raise invalid("That's more people than we have for your household.")
    _save(db, household, new, {each.id for each in shown.events}, None)
    text = "received a reply to an invitation"
    log_event(db, wedding["id"], "replies", text, None)
    send(db, wedding["id"], "replies", planners(db, wedding["id"]), text)
    return _open(db, new.token)[2]


def _save(
    db: sa.Connection,
    household: Row,
    new: NewReply,
    invited: set[str],
    entered_by: str | None,
) -> None:
    given = {each.event_id: each for each in new.answers}
    if not set(given) <= invited:
        raise not_found("event")
    if any(each.answer == "yes" and not each.attending for each in given.values()):
        raise invalid("Say how many people are coming.")
    for table in (rsvp_answers, rsvps):
        db.execute(table.delete().where(table.c.household_id == household["id"]))
    db.execute(
        rsvps.insert().values(
            household_id=household["id"],
            wedding_id=household["wedding_id"],
            entered_by=entered_by,
            replied_at=now(),
            **new.model_dump(include={"dietary", "access_needs", "note"}),
        )
    )
    for each in given.values():
        db.execute(
            rsvp_answers.insert().values(
                household_id=household["id"],
                event_id=each.event_id,
                answer=each.answer,
                attending=0 if each.answer == "no" else each.attending,
            )
        )


class FamilyReply(NewReply):
    """A reply that came by phone or in person."""


@router.put("/weddings/{wedding_id}/guests/{household_id}/reply", status_code=204)
def enter_reply(household_id: str, new: FamilyReply, me: Planner, db: Db) -> None:
    """Type in a reply that a household gave you some other way."""
    household = mine(db, me, households, household_id, "household")
    invited = sharing.invited_to(db, me.wedding_id)[household_id]
    _save(db, household, new, set(invited), me.user_id)
    record(db, me, "replies", "entered a reply for a household")


@router.get("/weddings/{wedding_id}/replies/totals")
def get_reply_totals(me: Member, db: Db) -> Totals:
    """Get how many people are coming to each event."""
    invited = sharing.invited_to(db, me.wedding_id)
    given = replies(db, me.wedding_id)
    totals = []
    for row in sharing.event_rows(db, me.wedding_id):
        asked = [each for each, chosen in invited.items() if row["id"] in chosen]
        answers = [
            answer
            for household_id in asked
            if household_id in given
            for answer in given[household_id].answers
            if answer.event_id == row["id"]
        ]
        said = [answer.answer for answer in answers]
        totals.append(
            EventTotal(
                event_id=row["id"],
                title=row["title"],
                date=row["date"],
                invited=len(asked),
                yes=said.count("yes"),
                no=said.count("no"),
                maybe=said.count("maybe"),
                waiting=len(asked) - len(said),
                attending=sum(
                    answer.attending for answer in answers if answer.answer == "yes"
                ),
            )
        )
    return Totals(
        events=totals,
        households=len(invited),
        replied=len(given),
        with_dietary=sum(bool(each.dietary) for each in given.values()),
        with_access_needs=sum(bool(each.access_needs) for each in given.values()),
    )
