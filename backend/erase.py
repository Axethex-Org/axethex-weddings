"""Erase what's no longer needed. Run it every day with `uv run -m backend.erase`.

Weddings deleted more than 30 days ago go completely. For the others, guests' contact
details and replies go some time after the last event. The organiser is told first, so
that there's time to export them.
"""

from datetime import timedelta

import sqlalchemy as sa

from backend.activity import log_event, send
from backend.db import Row, engine, many, now
from backend.guests import erase_households
from backend.tables import (
    activity,
    advised_dates,
    ai_drafts,
    approvals,
    ceremonies,
    ceremony_dependencies,
    ceremony_details,
    ceremony_items,
    ceremony_roles,
    detail_versions,
    events,
    export_log,
    group_events,
    guest_groups,
    households,
    invitations,
    member_invitations,
    memberships,
    notifications,
    people,
    review_requests,
    reviews,
    suggestion_reports,
    task_owners,
    tasks,
    tradition_contexts,
    weddings,
)

KEEP_DELETED = timedelta(days=30)
KEEP_GUESTS = timedelta(days=90)
WARN_BEFORE = timedelta(days=14)
KEEP_ADDRESSES = timedelta(days=1)


def _erase_wedding(db: sa.Connection, wedding_id: str) -> None:
    given = sa.select(tasks.c.id).where(tasks.c.wedding_id == wedding_id)
    groups = sa.select(guest_groups.c.id).where(guest_groups.c.wedding_id == wedding_id)
    _erase_guests(db, wedding_id)
    db.execute(task_owners.delete().where(task_owners.c.task_id.in_(given)))
    db.execute(group_events.delete().where(group_events.c.group_id.in_(groups)))
    for table in (
        ai_drafts,
        detail_versions,
        reviews,
        review_requests,
        suggestion_reports,
        ceremony_dependencies,
        ceremony_details,
        ceremony_items,
        ceremony_roles,
        people,
        tasks,
        advised_dates,
        events,
        ceremonies,
        tradition_contexts,
        guest_groups,
        approvals,
        invitations,
        export_log,
        notifications,
        activity,
        member_invitations,
        memberships,
    ):
        db.execute(table.delete().where(table.c.wedding_id == wedding_id))
    db.execute(weddings.delete().where(weddings.c.id == wedding_id))


def _erase_guests(db: sa.Connection, wedding_id: str) -> None:
    here = households.c.wedding_id == wedding_id
    erase_households(db, [*db.scalars(sa.select(households.c.id).where(here))])


def _finished(db: sa.Connection) -> list[Row]:
    """Return weddings whose last event was long enough ago to act on."""
    last = sa.func.max(events.c.date)
    return many(
        db,
        sa.select(weddings.c.id, weddings.c.guests_warned_at, last.label("last"))
        .join(events, events.c.wedding_id == weddings.c.id)
        .where(weddings.c.guests_erased_at.is_(None), weddings.c.deleted_at.is_(None))
        .group_by(weddings.c.id, weddings.c.guests_warned_at)
        .having(last <= now().date() - (KEEP_GUESTS - WARN_BEFORE)),
    )


def _organisers(db: sa.Connection, wedding_id: str) -> list[str]:
    return [
        *db.scalars(
            sa.select(memberships.c.user_id).where(
                memberships.c.wedding_id == wedding_id,
                memberships.c.role == "organiser",
            )
        )
    ]


def _look_after_guests(db: sa.Connection) -> None:
    for wedding in _finished(db):
        here = weddings.c.id == wedding["id"]
        warned = wedding["guests_warned_at"]
        if not warned:
            text = (
                "will erase your guest list and replies in "
                f"{WARN_BEFORE.days} days. Export them first if you want a copy"
            )
            send(
                db, wedding["id"], "announcements", _organisers(db, wedding["id"]), text
            )
            db.execute(weddings.update().where(here).values(guests_warned_at=now()))
        elif warned <= now() - WARN_BEFORE and (
            wedding["last"] <= now().date() - KEEP_GUESTS
        ):
            _erase_guests(db, wedding["id"])
            db.execute(weddings.update().where(here).values(guests_erased_at=now()))
            text = "erased the guest list, because the wedding is over"
            log_event(db, wedding["id"], "guests", text, None)


def erase() -> int:
    """Erase what's due, and return the number of weddings erased."""
    with engine.begin() as db:
        due = db.scalars(
            sa.select(weddings.c.id).where(weddings.c.deleted_at < now() - KEEP_DELETED)
        ).all()
        for wedding_id in due:
            _erase_wedding(db, wedding_id)
        _look_after_guests(db)
        # An address is only needed while its invitation is open.
        db.execute(
            member_invitations.update()
            .where(
                member_invitations.c.email.is_not(None),
                member_invitations.c.created_at < now() - KEEP_ADDRESSES,
                sa.or_(
                    member_invitations.c.used_at.is_not(None),
                    member_invitations.c.revoked_at.is_not(None),
                    member_invitations.c.expires_at < now(),
                ),
            )
            .values(email=None)
        )
    return len(due)


if __name__ == "__main__":
    print(f"Erased {erase()} weddings.")
