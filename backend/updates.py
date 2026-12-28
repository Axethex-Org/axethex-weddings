"""Emails about notifications that someone hasn't seen in the app.

The app sends them as it runs. `uv run -m backend.updates` sends whatever is waiting.
"""

import logging
import secrets
import threading
from datetime import timedelta
from itertools import groupby

import httpx
import sqlalchemy as sa
from fastapi import APIRouter, Request

from backend import accounts, mail
from backend.activity import SITE
from backend.config import settings
from backend.db import Db, Row, engine, many, now
from backend.limits import client_ip, limit
from backend.tables import memberships, notifications, profiles, wedding_name, weddings

log = logging.getLogger("axethex")
# Other changes can wait until someone next looks.
KINDS = ("announcements", "calendar", "tasks", "replies")
# Long enough to see it in the app first, and to put several into one email.
WAIT = timedelta(minutes=5)
TOO_LATE = timedelta(days=1)
AT_MOST_EVERY = timedelta(hours=1)
MOST_LINES = 10
CHECK_SECONDS = 60
PAUSE_SECONDS = 600
router = APIRouter()


def _due(db: sa.Connection) -> list[Row]:
    """Return what nobody has seen, for people who want emails."""
    lately = sa.select(notifications.c.user_id).where(
        notifications.c.emailed_at > now() - AT_MOST_EVERY
    )
    actors = profiles.alias()
    return many(
        db,
        sa.select(
            notifications,
            wedding_name.label("wedding_name"),
            sa.func.coalesce(actors.c.display_name, SITE).label("actor_name"),
        )
        .join(weddings, weddings.c.id == notifications.c.wedding_id)
        .join(profiles, profiles.c.user_id == notifications.c.user_id)
        .join(
            memberships,
            sa.and_(
                memberships.c.wedding_id == notifications.c.wedding_id,
                memberships.c.user_id == notifications.c.user_id,
            ),
        )
        .outerjoin(actors, actors.c.user_id == notifications.c.actor_id)
        .where(
            notifications.c.kind.in_(KINDS),
            notifications.c.read_at.is_(None),
            notifications.c.emailed_at.is_(None),
            notifications.c.created_at < now() - WAIT,
            notifications.c.created_at > now() - TOO_LATE,
            notifications.c.user_id.not_in(lately),
            profiles.c.email_updates,
            profiles.c.deleted_at.is_(None),
            memberships.c.status == "active",
            weddings.c.deleted_at.is_(None),
        )
        .order_by(notifications.c.user_id, notifications.c.id),
    )


def _mark(ids: list[int], *, sent: bool) -> bool:
    """Claim notifications before sending, or give them back. Only one claim wins."""
    waiting = notifications.c.emailed_at.is_(None)
    with engine.begin() as db:
        changed = db.execute(
            notifications.update()
            .where(notifications.c.id.in_(ids), waiting if sent else sa.true())
            .values(emailed_at=now() if sent else None)
        )
    return changed.rowcount > 0


def _token(user_id: str) -> str:
    """Return the secret that turns someone's emails off without signing in."""
    mine = profiles.c.user_id == user_id
    with engine.begin() as db:
        kept = db.scalar(sa.select(profiles.c.email_token).where(mine))
        if kept:
            return kept
        token = secrets.token_urlsafe(32)
        db.execute(profiles.update().where(mine).values(email_token=token))
        return token


def _write(user_id: str, rows: list[Row]) -> mail.Email:
    names = list(dict.fromkeys(row["wedding_name"] for row in rows))
    several = len(names) > 1
    lines = [
        f"{row['actor_name']} {row['text']}"
        + (f" ({row['wedding_name']})" if several else "")
        for row in rows[:MOST_LINES]
    ]
    if len(rows) > MOST_LINES:
        lines.append(f"And {len(rows) - MOST_LINES} more.")
    page = "/notifications" if several else f"/weddings/{rows[0]['wedding_id']}"
    token = _token(user_id)
    return mail.Email(
        to=accounts.email_of(user_id),
        subject="News from your weddings" if several else f"News from {names[0]}",
        lines=lines,
        action="Open your weddings" if several else "Open the wedding",
        url=settings.app_url + page,
        footer="You're getting this because you're in a wedding on AxeThex Weddings.",
        unsubscribe_page=f"{settings.app_url}/unsubscribe#{token}",
        unsubscribe_url=f"{settings.app_url}/api/v1/email/unsubscribe?token={token}",
    )


def send_due() -> int:
    """Send one email to each person who is due one, and return how many went."""
    with engine.begin() as db:
        due = _due(db)
    sent = 0
    for user_id, group in groupby(due, key=lambda row: row["user_id"]):
        rows = list(group)
        ids = [row["id"] for row in rows]
        if not _mark(ids, sent=True):
            continue
        try:
            mail.send(_write(user_id, rows))
            sent += 1
        except mail.NoSuchAddress:
            log.warning("address refused")
        except (mail.NotSent, httpx.HTTPError):
            _mark(ids, sent=False)
            raise
    return sent


def _keep_sending(stop: threading.Event) -> None:
    wait = CHECK_SECONDS
    while not stop.wait(wait):
        wait = CHECK_SECONDS
        try:
            send_due()
        except Exception as error:
            # Email is an extra. Whatever goes wrong here, the app carries on.
            log.warning("updates failed", extra={"reason": type(error).__name__})
            wait = PAUSE_SECONDS


def start() -> threading.Event:
    """Send emails in the background until the event is set."""
    stop = threading.Event()
    threading.Thread(target=_keep_sending, args=(stop,), daemon=True).start()
    return stop


@router.post("/email/unsubscribe", status_code=204)
def unsubscribe(token: str, request: Request, db: Db) -> None:
    """Turn off emails with the secret from one of them. This needs no account."""
    limit("unsubscribe", client_ip(request), 20, 60)
    db.execute(
        profiles.update()
        .where(profiles.c.email_token == token)
        .values(email_updates=False)
    )


if __name__ == "__main__":
    print(f"Sent {send_due()} emails.")
