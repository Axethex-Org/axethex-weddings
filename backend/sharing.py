"""What guests are shown, and whether someone approved exactly that.

An approval is a copy of the words, the events and who is invited to each. Its
fingerprint stops matching as soon as any of them changes, so nothing can be shared
that nobody approved.
"""

import hashlib
import json
from collections import defaultdict
from typing import Any

import sqlalchemy as sa

from backend.db import Row, many, one
from backend.tables import (
    approvals,
    events,
    group_events,
    household_events,
    households,
    invitations,
    shares,
)

SHOWN = ("title", "date", "start_time", "end_time", "place", "address", "time_zone")
WORDS = (
    "design",
    "colour",
    "language",
    "heading_en",
    "message_en",
    "heading_hi",
    "message_hi",
    "hosts",
    "reply_by",
)


def event_rows(db: sa.Connection, wedding_id: str) -> list[Row]:
    """Return a wedding's events in order, with the undecided ones last."""
    return many(
        db,
        sa.select(events)
        .where(events.c.wedding_id == wedding_id)
        .order_by(
            events.c.date.is_(None),
            events.c.date,
            events.c.start_time.is_(None),
            events.c.start_time,
            events.c.title,
        ),
    )


def household_rows(db: sa.Connection, wedding_id: str) -> list[Row]:
    """Return a wedding's households by name."""
    return many(
        db,
        sa.select(households)
        .where(households.c.wedding_id == wedding_id)
        .order_by(sa.func.lower(households.c.name), households.c.id),
    )


def invited_to(db: sa.Connection, wedding_id: str) -> dict[str, list[str]]:
    """Return the events that each household is invited to."""
    in_order = [row["id"] for row in event_rows(db, wedding_id)]
    here = sa.select(events.c.id).where(events.c.wedding_id == wedding_id)
    groups: dict[str, set[str]] = defaultdict(set)
    for row in many(
        db, sa.select(group_events).where(group_events.c.event_id.in_(here))
    ):
        groups[row["group_id"]].add(row["event_id"])
    own: dict[str, set[str]] = defaultdict(set)
    for row in many(
        db, sa.select(household_events).where(household_events.c.event_id.in_(here))
    ):
        own[row["household_id"]].add(row["event_id"])
    invited = {}
    for row in household_rows(db, wedding_id):
        chosen = own[row["id"]] if row["own_events"] else groups[row["group_id"] or ""]
        invited[row["id"]] = [each for each in in_order if each in chosen]
    return invited


def shown_event(row: Row) -> dict[str, Any]:
    """Return what a guest sees of an event."""
    return {
        key: value.isoformat() if hasattr(value, "isoformat") else value
        for key, value in ((key, row[key]) for key in SHOWN)
    }


def content(db: sa.Connection, wedding: Row) -> dict[str, Any] | None:
    """Return what would be approved now, or None if there's no invitation yet."""
    invitation = one(
        db, sa.select(invitations).where(invitations.c.wedding_id == wedding["id"])
    )
    if not invitation:
        return None
    invited = invited_to(db, wedding["id"])
    used = {event_id for chosen in invited.values() for event_id in chosen}
    words = {key: invitation[key] for key in WORDS}
    if words["reply_by"]:
        words["reply_by"] = words["reply_by"].isoformat()
    return {
        "couple": [wedding["partner_one"], wedding["partner_two"]],
        "words": words,
        "events": {
            row["id"]: shown_event(row)
            for row in event_rows(db, wedding["id"])
            if row["id"] in used
        },
        "invited": invited,
    }


def fingerprint(db: sa.Connection, wedding: Row) -> str:
    """Return a code that changes whenever something a guest sees does."""
    names = {row["id"]: row["name"] for row in household_rows(db, wedding["id"])}
    whole = json.dumps([content(db, wedding), names], sort_keys=True)
    return hashlib.sha256(whole.encode()).hexdigest()


def latest_approval(db: sa.Connection, wedding_id: str) -> Row | None:
    """Return the last approval, which is what guests are shown."""
    return one(
        db,
        sa.select(approvals)
        .where(approvals.c.wedding_id == wedding_id)
        .order_by(approvals.c.approved_at.desc())
        .limit(1),
    )


def current_approval(db: sa.Connection, wedding: Row) -> Row | None:
    """Return the last approval, if nothing has changed since."""
    approval = latest_approval(db, wedding["id"])
    if approval and approval["fingerprint"] == fingerprint(db, wedding):
        return approval
    return None


def last_shares(db: sa.Connection, wedding_id: str) -> dict[str, Row]:
    """Return the last time each household was marked as shared."""
    rows = many(
        db,
        sa.select(shares)
        .where(shares.c.wedding_id == wedding_id)
        .order_by(shares.c.shared_at),
    )
    return {row["household_id"]: row for row in rows}


def out_of_date(db: sa.Connection, wedding_id: str) -> dict[str, set[str]]:
    """Return the events that changed since each household was last sent them."""
    last = last_shares(db, wedding_id)
    if not last:
        return {}
    sent = {
        row["id"]: row["content"]["events"]
        for row in many(
            db, sa.select(approvals).where(approvals.c.wedding_id == wedding_id)
        )
    }
    current = {row["id"]: shown_event(row) for row in event_rows(db, wedding_id)}
    invited = invited_to(db, wedding_id)
    changed: dict[str, set[str]] = {}
    for household_id, share in last.items():
        before = sent.get(share["approval_id"], {})
        different = {
            event_id
            for event_id in invited.get(household_id, [])
            if event_id in before and before[event_id] != current[event_id]
        }
        if different:
            changed[household_id] = different
    return changed


def changed_events(db: sa.Connection, wedding_id: str) -> dict[str, int]:
    """Return how many households were sent something else about each event."""
    totals: dict[str, int] = defaultdict(int)
    for different in out_of_date(db, wedding_id).values():
        for event_id in different:
            totals[event_id] += 1
    return dict(totals)
