"""The activity feed, and the notifications that come from it."""

import re
from collections.abc import Iterable
from datetime import datetime
from typing import Annotated, Literal

import sqlalchemy as sa
from fastapi import APIRouter, Query
from pydantic import BaseModel, Field

from backend.access import Member, Membership, Planner
from backend.auth import SignedIn
from backend.db import Db, many, now
from backend.fields import Line
from backend.tables import (
    activity,
    memberships,
    muted_notifications,
    notifications,
    profiles,
    wedding_name,
    weddings,
)

Kind = Literal["members", "traditions", "calendar", "tasks", "replies", "announcements"]
PAGES = {
    "members": "people",
    "tasks": "preparations",
    "replies": "guests",
    "announcements": "",
}
PAGE = 30
# Who did something when it wasn't a member.
SITE = "AxeThex Weddings"
MENTION = re.compile(r"<@([0-9a-f-]{36})>")
router = APIRouter()


def mention(user_id: str) -> str:
    """Return what to write in place of a name, so a deleted account leaves none."""
    return f"<@{user_id}>"


def _with_names(db: sa.Connection, wedding_id: str, text: str) -> str:
    """Put names in place of mentions of people who are, or were, in the wedding."""
    found = MENTION.findall(text)
    if not found:
        return text
    people = many(
        db,
        sa.select(profiles.c.user_id, profiles.c.display_name)
        .join(memberships, memberships.c.user_id == profiles.c.user_id)
        .where(memberships.c.wedding_id == wedding_id, profiles.c.user_id.in_(found)),
    )
    names = {person["user_id"]: person["display_name"] for person in people}
    return MENTION.sub(lambda each: names.get(each[1], each[0]), text)


def touch(db: sa.Connection, wedding_id: str) -> None:
    """Tell open pages that something in the wedding has changed."""
    db.execute(
        weddings.update()
        .where(weddings.c.id == wedding_id)
        .values(revision=weddings.c.revision + 1)
    )


def record(db: sa.Connection, me: Membership, kind: str, text: str) -> None:
    """Add to the wedding's activity feed. The text follows the person's name.

    Use `mention` for anyone else's name. Every member can read this, so it must
    never hold anything about a guest.
    """
    log_event(db, me.wedding_id, kind, text, me.user_id)


def log_event(
    db: sa.Connection, wedding_id: str, kind: str, text: str, actor_id: str | None
) -> None:
    """Add to the activity feed. There is no actor if someone used a link."""
    db.execute(
        activity.insert().values(
            wedding_id=wedding_id,
            actor_id=actor_id,
            kind=kind,
            text=text,
            created_at=now(),
        )
    )
    touch(db, wedding_id)


def everyone(db: sa.Connection, wedding_id: str) -> set[str]:
    """Return the ids of a wedding's current members."""
    return set(
        db.scalars(
            sa.select(memberships.c.user_id).where(
                memberships.c.wedding_id == wedding_id, memberships.c.status == "active"
            )
        )
    )


def planners(db: sa.Connection, wedding_id: str) -> set[str]:
    """Return the ids of the organiser and the coordinators."""
    return set(
        db.scalars(
            sa.select(memberships.c.user_id).where(
                memberships.c.wedding_id == wedding_id,
                memberships.c.status == "active",
                memberships.c.role.in_(["organiser", "coordinator"]),
            )
        )
    )


def notify(
    db: sa.Connection, me: Membership, kind: Kind, people: Iterable[str], text: str
) -> None:
    """Notify members other than the person acting, unless they've turned this off.

    The text must not hold anything about a guest.
    """
    send(db, me.wedding_id, kind, people, text, actor_id=me.user_id)


def send(  # noqa: PLR0913
    db: sa.Connection,
    wedding_id: str,
    kind: Kind,
    people: Iterable[str],
    text: str,
    *,
    actor_id: str | None = None,
) -> None:
    """Save notifications. Without an actor, they come from the site.

    `updates` emails the ones nobody has read. Push messages would start here too.
    """
    muted = set(
        db.scalars(
            sa.select(muted_notifications.c.user_id).where(
                muted_notifications.c.kind == kind
            )
        )
    )
    chosen = (set(people) & everyone(db, wedding_id)) - muted - {actor_id}
    page = PAGES.get(kind, kind)
    for user_id in sorted(chosen):
        db.execute(
            notifications.insert().values(
                user_id=user_id,
                wedding_id=wedding_id,
                actor_id=actor_id,
                kind=kind,
                text=text,
                page=page,
                created_at=now(),
            )
        )


class Event(BaseModel):
    id: int
    actor_name: str
    kind: str
    text: str
    created_at: datetime


class EventPage(BaseModel):
    events: list[Event]
    next_before: int | None


class Notification(BaseModel):
    id: int
    wedding_id: str
    wedding_name: str
    actor_name: str
    kind: Kind
    text: str
    page: str
    created_at: datetime
    read_at: datetime | None


class NotificationPage(BaseModel):
    unread: int
    notifications: list[Notification]


class MutedKinds(BaseModel):
    muted: list[Kind]
    email: bool


class Announcement(BaseModel):
    text: Line = Field(max_length=280)


class Revision(BaseModel):
    revision: int


@router.get("/weddings/{wedding_id}/revision")
def get_revision(me: Member) -> Revision:
    """Get a number that goes up whenever the wedding changes."""
    return Revision(revision=me.wedding["revision"])


@router.get("/weddings/{wedding_id}/activity")
def list_activity(
    me: Member, db: Db, before: Annotated[int | None, Query()] = None
) -> EventPage:
    """List what has happened in a wedding, newest first."""
    query = (
        sa.select(
            activity,
            sa.func.coalesce(profiles.c.display_name, SITE).label("actor_name"),
        )
        .outerjoin(profiles, profiles.c.user_id == activity.c.actor_id)
        .where(activity.c.wedding_id == me.wedding_id)
        .order_by(activity.c.id.desc())
        .limit(PAGE + 1)
    )
    if before:
        query = query.where(activity.c.id < before)
    rows = many(db, query)
    events = [Event.model_validate(row) for row in rows[:PAGE]]
    for event in events:
        event.text = _with_names(db, me.wedding_id, event.text)
    more = len(rows) > PAGE
    return EventPage(events=events, next_before=events[-1].id if more else None)


@router.post("/weddings/{wedding_id}/announcements", status_code=204)
def announce(announcement: Announcement, me: Planner, db: Db) -> None:
    """Tell everyone in the wedding something."""
    record(db, me, "announcements", f"announced: {announcement.text}")
    text = f"announced: {announcement.text}"
    notify(db, me, "announcements", everyone(db, me.wedding_id), text)


def _mine(user_id: str) -> sa.ColumnElement[bool]:
    active = sa.select(memberships.c.wedding_id).where(
        memberships.c.user_id == user_id, memberships.c.status == "active"
    )
    return sa.and_(
        notifications.c.user_id == user_id,
        notifications.c.wedding_id.in_(active),
        notifications.c.wedding_id.in_(
            sa.select(weddings.c.id).where(weddings.c.deleted_at.is_(None))
        ),
    )


@router.get("/notifications")
def list_notifications(user: SignedIn, db: Db) -> NotificationPage:
    """List your latest notifications."""
    rows = many(
        db,
        sa.select(
            notifications,
            wedding_name.label("wedding_name"),
            sa.func.coalesce(profiles.c.display_name, SITE).label("actor_name"),
        )
        .join(weddings, weddings.c.id == notifications.c.wedding_id)
        .outerjoin(profiles, profiles.c.user_id == notifications.c.actor_id)
        .where(_mine(user.id))
        .order_by(notifications.c.id.desc())
        .limit(PAGE),
    )
    unread = db.scalar(
        sa.select(sa.func.count())
        .select_from(notifications)
        .where(_mine(user.id), notifications.c.read_at.is_(None))
    )
    return NotificationPage(
        unread=unread or 0,
        notifications=[Notification.model_validate(row) for row in rows],
    )


@router.post("/notifications/read", status_code=204)
def read_notifications(user: SignedIn, db: Db) -> None:
    """Mark all your notifications as read."""
    db.execute(
        notifications.update()
        .where(notifications.c.user_id == user.id, notifications.c.read_at.is_(None))
        .values(read_at=now())
    )


@router.get("/notifications/preferences")
def get_notification_preferences(user: SignedIn, db: Db) -> MutedKinds:
    """Get the kinds of notification you've turned off."""
    kinds = db.scalars(
        sa.select(muted_notifications.c.kind).where(
            muted_notifications.c.user_id == user.id
        )
    )
    email = db.scalar(
        sa.select(profiles.c.email_updates).where(profiles.c.user_id == user.id)
    )
    return MutedKinds.model_validate({"muted": sorted(kinds), "email": email})


@router.put("/notifications/preferences")
def set_notification_preferences(
    choice: MutedKinds, user: SignedIn, db: Db
) -> MutedKinds:
    """Choose the kinds of notification to turn off, and whether to email the rest."""
    db.execute(
        profiles.update()
        .where(profiles.c.user_id == user.id)
        .values(email_updates=choice.email)
    )
    db.execute(
        muted_notifications.delete().where(muted_notifications.c.user_id == user.id)
    )
    for kind in sorted(set(choice.muted)):
        db.execute(muted_notifications.insert().values(user_id=user.id, kind=kind))
    return MutedKinds.model_validate(
        {"muted": sorted(set(choice.muted)), "email": choice.email}
    )
