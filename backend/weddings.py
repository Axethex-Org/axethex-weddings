"""Weddings, what each side says about its tradition, and the overview."""

from datetime import date, datetime, timedelta
from typing import Annotated, Literal, Self
from zoneinfo import ZoneInfo

import sqlalchemy as sa
from fastapi import APIRouter
from pydantic import BaseModel, Field, StringConstraints, model_validator

from backend.access import Member, Membership, Organiser, Planner, Role, save
from backend.activity import record
from backend.auth import SignedIn
from backend.config import settings
from backend.db import Db, Row, count, many, new_id, now, one
from backend.errors import conflict, invalid, not_allowed
from backend.fields import Line, Names, ShortWords, TimeZone, Words
from backend.limits import limit
from backend.tables import (
    ceremonies,
    ceremony_details,
    ceremony_roles,
    events,
    households,
    invitations,
    memberships,
    rsvps,
    task_owners,
    tasks,
    tradition_contexts,
    weddings,
)

NEW_FOR = timedelta(days=7)
Status = Literal["planning", "completed", "archived"]
Side = Literal["one", "two"]
Month = Annotated[str, StringConstraints(pattern=r"^\d{4}-(0[1-9]|1[0-2])$")]
router = APIRouter()


class WeddingDetails(BaseModel):
    partner_one: Line
    partner_two: Line
    date_kind: Literal["undecided", "month", "range", "exact"] = "undecided"
    month: Month | None = None
    start_date: date | None = None
    end_date: date | None = None
    locations: Names = []
    languages: Names = []
    time_zone: TimeZone = "Asia/Kolkata"
    expected_guests: int | None = Field(default=None, ge=0, le=20_000)
    status: Status = "planning"

    @model_validator(mode="after")
    def dates_fit(self) -> Self:
        """Check the dates, and forget the ones that this kind doesn't use."""
        if self.date_kind == "month" and not self.month:
            raise ValueError("Choose a month.")
        if self.date_kind in ("range", "exact") and not self.start_date:
            raise ValueError("Choose a date.")
        if self.date_kind == "range":
            if not self.end_date:
                raise ValueError("Choose the last date too.")
            if self.start_date and self.end_date < self.start_date:
                raise ValueError("The last date can't be before the first.")
        else:
            self.end_date = None
        if self.date_kind not in ("range", "exact"):
            self.start_date = None
        if self.date_kind != "month":
            self.month = None
        return self


class NewWedding(WeddingDetails):
    adults_agree: bool = False


class WeddingChange(WeddingDetails):
    version: int


class Wedding(WeddingDetails):
    id: str
    version: int
    created_at: datetime
    my_role: Role
    guests_erased_at: datetime | None


class TraditionContext(BaseModel):
    """One side's answers. Every one is optional, and none is ever guessed."""

    country: ShortWords = ""
    state: ShortWords = ""
    district: ShortWords = ""
    town: ShortWords = ""
    tradition: ShortWords = ""
    languages: ShortWords = ""
    known_ceremonies: Names = []
    customs: Words = ""


class Traditions(BaseModel):
    one: TraditionContext = TraditionContext()
    two: TraditionContext = TraditionContext()


class Pointer(BaseModel):
    text: str
    page: str


class NextEvent(BaseModel):
    title: str
    date: date
    place: str
    confirmed: bool


class Progress(BaseModel):
    ceremonies: int
    questions: int
    tasks: int
    tasks_done: int
    households: int
    replies: int


class Overview(BaseModel):
    wedding: Wedding
    member_count: int
    first_day: date | None
    days_to_go: int | None
    next_events: list[NextEvent]
    next_step: Pointer
    needs_you: list[Pointer]
    progress: Progress
    new_here: bool


def today(wedding: Row) -> date:
    """Return today's date where the wedding is."""
    return datetime.now(ZoneInfo(wedding["time_zone"])).date()


def _wedding(row: Row, role: str) -> Wedding:
    return Wedding.model_validate({**row, "my_role": role})


def may_start(db: sa.Connection, user: SignedIn) -> bool:
    """Whether someone can start a wedding. During the pilot, not everyone can."""
    if not settings.wedding_starters or user.email in settings.wedding_starters:
        return True
    return count(db, memberships, memberships.c.user_id == user.id) > 0


@router.post("/weddings", status_code=201)
def create_wedding(new: NewWedding, user: SignedIn, db: Db) -> Wedding:
    """Create a wedding, with you as its organiser."""
    limit("wedding", user.id, 20, 86_400)
    if not may_start(db, user):
        raise not_allowed(
            "We're only open to invited families for now. Ask a relative to invite you."
        )
    if not new.adults_agree:
        raise invalid("Confirm that both partners are adults who agree to marry.")
    wedding_id = new_id()
    db.execute(
        weddings.insert().values(
            id=wedding_id,
            created_by=user.id,
            created_at=now(),
            adults_confirmed_by=user.id,
            adults_confirmed_at=now(),
            **new.model_dump(exclude={"adults_agree"}),
        )
    )
    db.execute(
        memberships.insert().values(
            wedding_id=wedding_id,
            user_id=user.id,
            role="organiser",
            join_order=1,
            joined_at=now(),
        )
    )
    row = one(db, sa.select(weddings).where(weddings.c.id == wedding_id))
    assert row  # noqa: S101
    return _wedding(row, "organiser")


@router.get("/weddings")
def list_weddings(user: SignedIn, db: Db) -> list[Wedding]:
    """List your weddings, newest first."""
    rows = many(
        db,
        sa.select(weddings, memberships.c.role)
        .join(memberships)
        .where(
            memberships.c.user_id == user.id,
            memberships.c.status == "active",
            weddings.c.deleted_at.is_(None),
        )
        .order_by(weddings.c.created_at.desc()),
    )
    return [_wedding(row, row["role"]) for row in rows]


@router.get("/weddings/{wedding_id}")
def get_wedding(me: Member) -> Wedding:
    """Get a wedding."""
    return _wedding(me.wedding, me.role)


@router.put("/weddings/{wedding_id}")
def update_wedding(change: WeddingChange, me: Planner, db: Db) -> Wedding:
    """Change a wedding's details."""
    values = change.model_dump(exclude={"version"})
    newer = _wedding(me.wedding, me.role)
    row = save(db, weddings, me.wedding, change.version, values, newer=newer)
    if values["status"] != me.wedding["status"]:
        record(db, me, "wedding", f"marked the wedding as {values['status']}")
    else:
        record(db, me, "wedding", "updated the wedding's details")
    return _wedding(row, me.role)


@router.delete("/weddings/{wedding_id}", status_code=204)
def delete_wedding(me: Organiser, db: Db) -> None:
    """Delete a wedding for everyone. It's erased for good after 30 days."""
    db.execute(
        weddings.update().where(weddings.c.id == me.wedding_id).values(deleted_at=now())
    )


def read_traditions(db: sa.Connection, wedding_id: str) -> Traditions:
    """Return what both sides have said."""
    rows = many(
        db,
        sa.select(tradition_contexts).where(
            tradition_contexts.c.wedding_id == wedding_id
        ),
    )
    return Traditions.model_validate({row["side"]: row for row in rows})


@router.get("/weddings/{wedding_id}/traditions")
def get_traditions(me: Member, db: Db) -> Traditions:
    """Get what each side of the family has said about its tradition."""
    return read_traditions(db, me.wedding_id)


@router.put("/weddings/{wedding_id}/traditions/{side}")
def set_tradition(
    side: Side, context: TraditionContext, me: Planner, db: Db
) -> Traditions:
    """Save one side's answers, in its own words."""
    key = {"wedding_id": me.wedding_id, "side": side}
    db.execute(
        tradition_contexts.delete().where(
            tradition_contexts.c.wedding_id == me.wedding_id,
            tradition_contexts.c.side == side,
        )
    )
    db.execute(tradition_contexts.insert().values(**key, **context.model_dump()))
    # The answers can be sensitive, so the feed says only that they changed.
    record(db, me, "traditions", "updated what the family knows about its traditions")
    return read_traditions(db, me.wedding_id)


def _needs_you(me: Membership, db: sa.Connection) -> list[Pointer]:
    mine = db.scalars(
        sa.select(tasks.c.title)
        .join(task_owners)
        .where(
            tasks.c.wedding_id == me.wedding_id,
            task_owners.c.user_id == me.user_id,
            tasks.c.status.not_in(["done", "cancelled"]),
        )
        .order_by(tasks.c.due_date.is_(None), tasks.c.due_date)
        .limit(5)
    )
    return [Pointer(text=title, page="preparations") for title in mine]


def _progress(me: Membership, db: sa.Connection) -> Progress:
    here = me.wedding_id
    kept = sa.select(ceremonies.c.id).where(
        ceremonies.c.wedding_id == here, ceremonies.c.status == "included"
    )
    live = tasks.c.status != "cancelled"
    return Progress(
        ceremonies=count(
            db,
            ceremonies,
            ceremonies.c.wedding_id == here,
            ceremonies.c.status == "included",
        ),
        questions=count(
            db,
            ceremony_details,
            ceremony_details.c.ceremony_id.in_(kept),
            ceremony_details.c.state == "to_confirm",
        ),
        tasks=count(db, tasks, tasks.c.wedding_id == here, live),
        tasks_done=count(
            db, tasks, tasks.c.wedding_id == here, tasks.c.status == "done"
        ),
        households=count(db, households, households.c.wedding_id == here),
        replies=count(db, rsvps, rsvps.c.wedding_id == here),
    )


def _next_step(
    me: Membership, db: sa.Connection, progress: Progress, needs_you: list[Pointer]
) -> Pointer:
    """Return the first step of the journey that still needs doing."""

    def none(table: sa.Table, *where: sa.ColumnElement[bool]) -> bool:
        return not count(db, table, table.c.wedding_id == me.wedding_id, *where)

    first = needs_you[:1] or [Pointer(text="", page="")]
    steps = (
        (not progress.ceremonies, "Discover the traditions you'd like.", "traditions"),
        (none(events), "Put your ceremonies on the calendar.", "calendar"),
        (bool(needs_you), first[0].text, first[0].page),
        (none(ceremony_roles) and none(tasks), "Share out the work.", "preparations"),
        (me.plans and not progress.households, "Add your guests.", "guests"),
        (me.plans and none(invitations), "Create your invitation.", "invitations"),
        (
            me.plans and progress.replies < progress.households,
            "See who has replied.",
            "guests",
        ),
        (bool(progress.questions), "Ask an elder what's still open.", "traditions"),
        (True, "See how everything is coming together.", "calendar"),
    )
    text, page = next((text, page) for due, text, page in steps if due)
    return Pointer(text=text, page=page)


def _coming(me: Membership, db: sa.Connection) -> list[NextEvent]:
    rows = many(
        db,
        sa.select(events)
        .where(
            events.c.wedding_id == me.wedding_id,
            events.c.date >= today(me.wedding),
        )
        .order_by(events.c.date, events.c.start_time)
        .limit(4),
    )
    return [
        NextEvent.model_validate({**row, "confirmed": row["status"] == "confirmed"})
        for row in rows
    ]


@router.get("/weddings/{wedding_id}/overview")
def get_overview(me: Member, db: Db) -> Overview:
    """Get how the wedding is coming together, and what needs you."""
    place = one(
        db,
        sa.select(memberships.c.joined_at, memberships.c.join_order).where(
            memberships.c.wedding_id == me.wedding_id,
            memberships.c.user_id == me.user_id,
        ),
    )
    assert place  # noqa: S101
    progress, needs_you = _progress(me, db), _needs_you(me, db)
    coming = _coming(me, db)
    first_day = me.wedding["start_date"] or (coming[0].date if coming else None)
    left = (first_day - today(me.wedding)).days if first_day else None
    return Overview(
        wedding=_wedding(me.wedding, me.role),
        member_count=count(
            db,
            memberships,
            memberships.c.wedding_id == me.wedding_id,
            memberships.c.status == "active",
        ),
        first_day=first_day,
        days_to_go=left if left is not None and left >= 0 else None,
        next_events=coming,
        next_step=_next_step(me, db, progress, needs_you),
        needs_you=needs_you,
        progress=progress,
        new_here=place["join_order"] > 1 and now() - place["joined_at"] < NEW_FOR,
    )


def forbid_erased(me: Membership) -> None:
    """Refuse new guests once their details have been erased after the wedding."""
    if me.wedding["guests_erased_at"]:
        raise conflict("This wedding is over, and its guest list has been erased.")
