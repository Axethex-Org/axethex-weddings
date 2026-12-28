"""When things happen, and practical clashes. It never judges whether a date is good."""

import datetime as dt
from itertools import combinations
from typing import Literal, Self
from zoneinfo import ZoneInfo

import sqlalchemy as sa
from fastapi import APIRouter
from pydantic import BaseModel, Field, model_validator

from backend import sharing
from backend.access import Member, Membership, Planner, mine, save
from backend.activity import everyone, notify, record
from backend.ceremonies import Ceremony, read
from backend.db import Db, Row, count, many, new_id, now
from backend.errors import conflict
from backend.fields import Line, ShortWords, TimeZone, Words
from backend.tables import (
    advised_dates,
    ceremonies,
    events,
    group_events,
    household_events,
    rsvp_answers,
)

MOST_EVENTS = 100
# Sorts an event without a time after the others on its day.
LAST = dt.datetime.max.replace(tzinfo=dt.UTC)
router = APIRouter()


class EventDetails(BaseModel):
    """Anything can be left undecided. Times are local to the time zone."""

    title: Line
    ceremony_id: str | None = None
    date: dt.date | None = None
    start_time: dt.time | None = None
    end_time: dt.time | None = None
    place: ShortWords = ""
    address: ShortWords = ""
    time_zone: TimeZone
    status: Literal["draft", "confirmed"] = "draft"
    notes: Words = ""

    @model_validator(mode="after")
    def makes_sense(self) -> Self:
        """Check that there are enough answers to go with each other."""
        if self.status == "confirmed" and not self.date:
            raise ValueError("Choose a date before you confirm it.")
        if self.start_time and not self.date:
            raise ValueError("Choose a date to go with the time.")
        if self.end_time and not self.start_time:
            raise ValueError("Add a start time too.")
        return self


class EventChange(EventDetails):
    version: int


class CalendarEvent(EventDetails):
    id: str
    version: int
    starts_at: dt.datetime | None
    ends_at: dt.datetime | None
    # Households that were sent something different. Members see only the number.
    out_of_date: int


class Clash(BaseModel):
    kind: Literal["overlap", "order"]
    event_ids: list[str]
    text: str


class NewAdvisedDate(BaseModel):
    """What the family's own authority said. The product gives no opinion on it."""

    advised: Line
    advised_by: Line
    calendar: ShortWords = ""
    worked_out_for: ShortWords = ""
    event_id: str | None = None


class AdvisedDate(NewAdvisedDate):
    id: str
    recorded_by: str
    created_at: dt.datetime


class Calendar(BaseModel):
    events: list[CalendarEvent]
    clashes: list[Clash]
    advised: list[AdvisedDate]
    not_placed: list[str] = Field(description="Ceremonies with no event yet")


def _moments(row: Row) -> tuple[dt.datetime | None, dt.datetime | None]:
    """Return when an event starts and ends in UTC. It may end after midnight."""
    if not row["date"] or not row["start_time"]:
        return None, None
    zone = ZoneInfo(row["time_zone"])
    start = dt.datetime.combine(row["date"], row["start_time"], zone)
    end = None
    if row["end_time"]:
        late = row["end_time"] <= row["start_time"]
        day = row["date"] + dt.timedelta(days=1 if late else 0)
        end = dt.datetime.combine(day, row["end_time"], zone).astimezone(dt.UTC)
    return start.astimezone(dt.UTC), end


def _overlaps(one: CalendarEvent, two: CalendarEvent) -> bool:
    if not one.starts_at or not two.starts_at:
        return False
    first, second = sorted((one, two), key=lambda each: each.starts_at or now())
    if first.starts_at == second.starts_at:
        return True
    return bool(first.ends_at and second.starts_at and second.starts_at < first.ends_at)


def _before(one: CalendarEvent, two: CalendarEvent) -> bool:
    """Whether the first event is known to start before the second."""
    if one.starts_at and two.starts_at:
        return one.starts_at < two.starts_at
    return bool(one.date and two.date and one.date < two.date)


def _clashes(found: list[CalendarEvent], known: list[Ceremony]) -> list[Clash]:
    clashes = [
        Clash(
            kind="overlap",
            event_ids=[one.id, two.id],
            text=f"“{one.title}” and “{two.title}” are at the same time.",
        )
        for one, two in combinations(found, 2)
        if _overlaps(one, two)
    ]
    after = {each.id: each.after for each in known}
    for event in found:
        for earlier in found:
            if earlier.ceremony_id in after.get(event.ceremony_id or "", []) and (
                _before(event, earlier)
            ):
                text = (
                    f"You said “{event.title}” comes after “{earlier.title}”, "
                    "but it starts first."
                )
                clashes.append(
                    Clash(kind="order", event_ids=[event.id, earlier.id], text=text)
                )
    return clashes


def _calendar(db: sa.Connection, wedding_id: str) -> Calendar:
    changed = sharing.changed_events(db, wedding_id)
    found = []
    for row in sharing.event_rows(db, wedding_id):
        starts_at, ends_at = _moments(row)
        found.append(
            CalendarEvent.model_validate(
                {
                    **row,
                    "starts_at": starts_at,
                    "ends_at": ends_at,
                    "out_of_date": changed.get(row["id"], 0),
                }
            )
        )
    # A time zone can put a later clock time first.
    found.sort(key=lambda each: (each.date or dt.date.max, each.starts_at or LAST))
    known = read(db, wedding_id, ceremonies.c.status == "included")
    placed = {event.ceremony_id for event in found}
    advised = many(
        db,
        sa.select(advised_dates)
        .where(advised_dates.c.wedding_id == wedding_id)
        .order_by(advised_dates.c.created_at),
    )
    return Calendar(
        events=found,
        clashes=_clashes(found, known),
        advised=[AdvisedDate.model_validate(row) for row in advised],
        not_placed=[each.id for each in known if each.id not in placed],
    )


@router.get("/weddings/{wedding_id}/calendar")
def get_calendar(me: Member, db: Db) -> Calendar:
    """Get the events in order, with any practical clashes."""
    return _calendar(db, me.wedding_id)


def _check_ceremony(db: sa.Connection, me: Membership, details: EventDetails) -> None:
    if details.ceremony_id:
        mine(db, me, ceremonies, details.ceremony_id, "ceremony")


@router.post("/weddings/{wedding_id}/events", status_code=201)
def create_event(new: EventDetails, me: Planner, db: Db) -> Calendar:
    """Add an event. Only its title is needed."""
    _check_ceremony(db, me, new)
    if count(db, events, events.c.wedding_id == me.wedding_id) >= MOST_EVENTS:
        raise conflict("That's as many events as one wedding can hold.")
    db.execute(
        events.insert().values(
            id=new_id(), wedding_id=me.wedding_id, **new.model_dump()
        )
    )
    record(db, me, "calendar", f"added “{new.title}” to the calendar")
    return _calendar(db, me.wedding_id)


@router.put("/weddings/{wedding_id}/events/{event_id}")
def update_event(event_id: str, change: EventChange, me: Planner, db: Db) -> Calendar:
    """Change an event. A clash is a warning, and never stops you."""
    row = mine(db, me, events, event_id, "event")
    _check_ceremony(db, me, change)
    save(db, events, row, change.version, change.model_dump(exclude={"version"}))
    record(db, me, "calendar", f"changed “{change.title}”")
    shown = ("date", "start_time", "place")
    moved = any(row[key] != getattr(change, key) for key in shown)
    if moved and "confirmed" in (row["status"], change.status):
        people = everyone(db, me.wedding_id)
        notify(db, me, "calendar", people, f"changed when or where “{change.title}” is")
    return _calendar(db, me.wedding_id)


@router.delete("/weddings/{wedding_id}/events/{event_id}")
def delete_event(event_id: str, me: Planner, db: Db) -> Calendar:
    """Delete an event, and any replies about it."""
    row = mine(db, me, events, event_id, "event")
    for table in (group_events, household_events, rsvp_answers):
        db.execute(table.delete().where(table.c.event_id == event_id))
    db.execute(
        advised_dates.update()
        .where(advised_dates.c.event_id == event_id)
        .values(event_id=None)
    )
    db.execute(events.delete().where(events.c.id == event_id))
    record(db, me, "calendar", f"deleted “{row['title']}” from the calendar")
    return _calendar(db, me.wedding_id)


@router.post("/weddings/{wedding_id}/advised-dates", status_code=201)
def create_advised_date(new: NewAdvisedDate, me: Planner, db: Db) -> Calendar:
    """Write down a date that the family's own authority advised, and who said it."""
    if new.event_id:
        mine(db, me, events, new.event_id, "event")
    db.execute(
        advised_dates.insert().values(
            id=new_id(),
            wedding_id=me.wedding_id,
            recorded_by=me.user_id,
            created_at=now(),
            **new.model_dump(),
        )
    )
    record(db, me, "calendar", "wrote down a date the family was advised")
    return _calendar(db, me.wedding_id)


@router.delete("/weddings/{wedding_id}/advised-dates/{advised_id}")
def delete_advised_date(advised_id: str, me: Planner, db: Db) -> Calendar:
    """Delete an advised date."""
    mine(db, me, advised_dates, advised_id, "date")
    db.execute(advised_dates.delete().where(advised_dates.c.id == advised_id))
    record(db, me, "calendar", "deleted an advised date")
    return _calendar(db, me.wedding_id)
