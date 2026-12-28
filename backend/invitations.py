"""The invitation: its words, its approval, and sharing it one household at a time.

A member sends each message from their own WhatsApp. The app can't know whether it
arrived, so it never says so.
"""

from datetime import date, datetime
from typing import Annotated, Literal
from urllib.parse import quote

import sqlalchemy as sa
from fastapi import APIRouter
from pydantic import BaseModel, StringConstraints

from backend import sharing
from backend.access import Membership, Planner, mine
from backend.activity import record
from backend.config import settings
from backend.db import Db, Row, insert_new, new_id, now, one
from backend.errors import Problem, conflict, invalid
from backend.fields import ShortWords
from backend.guests import GuestList, new_link, read_guests
from backend.links import guest_secret
from backend.rsvps import GuestPage, page
from backend.tables import approvals, households, invitations, shares
from backend.weddings import today

MOST_WORDS = 1500
Message = Annotated[
    str, StringConstraints(strip_whitespace=True, max_length=MOST_WORDS)
]
MESSAGES = {
    "en": "Dear {name},\n\n{couple} would love you to celebrate their wedding with "
    "them. This is your invitation, and the place to reply:\n{url}\n\nThe link is "
    "only for your household, so please don't pass it on.",
    "hi": "प्रिय {name},\n\n{couple} के विवाह में आप सादर आमंत्रित हैं। आपका निमंत्रण और "
    "उत्तर देने का पृष्ठ यहाँ है:\n{url}\n\nयह लिंक केवल आपके परिवार के लिए है, कृपया इसे "
    "आगे न भेजें।",
}
router = APIRouter()


class InvitationDetails(BaseModel):
    design: Literal["garland", "arch", "lanterns", "simple"] = "garland"
    colour: Literal["rose", "marigold", "leaf", "ink"] = "rose"
    language: Literal["en", "hi", "both"] = "en"
    heading_en: ShortWords = ""
    message_en: Message = ""
    heading_hi: ShortWords = ""
    message_hi: Message = ""
    hosts: ShortWords = ""
    reply_by: date | None = None
    # AI wrote these words, and nobody has checked them yet.
    unchecked_en: bool = False
    unchecked_hi: bool = False


class InvitationChange(InvitationDetails):
    version: int


class Invitation(InvitationDetails):
    version: int
    status: Literal["draft", "approved"]
    approved_by: str | None
    approved_at: datetime | None
    # What still has to be done before it can be approved.
    to_do: list[str]
    fingerprint: str


class Approval(BaseModel):
    """The fingerprint is of what the member saw in the preview."""

    fingerprint: str


class ShareRequest(BaseModel):
    again: bool = False


class ShareLink(BaseModel):
    url: str
    message: str
    whatsapp_url: str


def _row(db: sa.Connection, me: Membership) -> Row | None:
    return one(
        db, sa.select(invitations).where(invitations.c.wedding_id == me.wedding_id)
    )


def _words_to_do(row: Row) -> list[str]:
    found = []
    for code, name in (("en", "English"), ("hi", "Hindi")):
        if row["language"] not in (code, "both"):
            continue
        if not row[f"heading_{code}"] or not row[f"message_{code}"]:
            found.append(f"Write the heading and message in {name}.")
        elif row[f"unchecked_{code}"]:
            found.append(f"Check the {name} words that AI wrote.")
    return found


def _to_do(db: sa.Connection, me: Membership, row: Row | None) -> list[str]:
    if not row:
        return ["Write your invitation."]
    found = _words_to_do(row)
    invited = sharing.invited_to(db, me.wedding_id)
    if not invited:
        found.append("Add your guests.")
    missing = sum(not chosen for chosen in invited.values())
    if missing:
        found.append(f"Choose events for the {missing} households that have none.")
    used = {event_id for chosen in invited.values() for event_id in chosen}
    found += [
        f"Confirm the date of “{event['title']}”."
        for event in sharing.event_rows(db, me.wedding_id)
        if event["id"] in used and event["status"] != "confirmed"
    ]
    return found


def _invitation(db: sa.Connection, me: Membership) -> Invitation:
    row = _row(db, me)
    approval = sharing.current_approval(db, me.wedding)
    return Invitation.model_validate(
        {
            **(row or {"version": 0}),
            "status": "approved" if approval else "draft",
            "approved_by": approval["approved_by"] if approval else None,
            "approved_at": approval["approved_at"] if approval else None,
            "to_do": _to_do(db, me, row),
            "fingerprint": sharing.fingerprint(db, me.wedding),
        }
    )


@router.get("/weddings/{wedding_id}/invitation")
def get_invitation(me: Planner, db: Db) -> Invitation:
    """Get the invitation, and what has to be done before it can be approved."""
    return _invitation(db, me)


@router.put("/weddings/{wedding_id}/invitation")
def update_invitation(change: InvitationChange, me: Planner, db: Db) -> Invitation:
    """Change the invitation. This withdraws any approval."""
    values = change.model_dump(exclude={"version"})
    if change.version:
        saved = db.execute(
            invitations.update()
            .where(
                invitations.c.wedding_id == me.wedding_id,
                invitations.c.version == change.version,
            )
            .values(version=invitations.c.version + 1, **values)
        ).rowcount
    else:
        saved = insert_new(db, invitations, wedding_id=me.wedding_id, **values)
    if not saved:
        raise conflict("Someone else just changed this.", _invitation(db, me))
    record(db, me, "invitations", "changed the invitation")
    return _invitation(db, me)


@router.get("/weddings/{wedding_id}/invitation/preview")
def preview_guest_page(
    me: Planner, db: Db, household_id: str | None = None
) -> GuestPage:
    """See the invitation as a household will. With no household, it's an example."""
    content = sharing.content(db, me.wedding)
    if not content:
        raise conflict("Write your invitation first.")
    if household_id:
        household = mine(db, me, households, household_id, "household")
        chosen = content["invited"][household_id]
    else:
        household = {"name": "Guest name", "adults": 2, "children": 0}
        household["language"] = "hi" if content["words"]["language"] == "hi" else "en"
        chosen = list(content["events"])
        if not chosen:
            for row in sharing.event_rows(db, me.wedding_id):
                content["events"][row["id"]] = sharing.shown_event(row)
            chosen = list(content["events"])
    return page(
        content,
        household,
        chosen,
        known=set(content["events"]),
        today=today(me.wedding),
    )


@router.post("/weddings/{wedding_id}/invitation/approve")
def approve_invitation(approval: Approval, me: Planner, db: Db) -> Invitation:
    """Approve exactly what you saw: the words, the events and the list."""
    current = sharing.fingerprint(db, me.wedding)
    if approval.fingerprint != current:
        raise conflict("Something changed since you looked. Check the preview again.")
    to_do = _to_do(db, me, _row(db, me))
    if to_do:
        raise invalid(to_do[0])
    db.execute(
        approvals.insert().values(
            id=new_id(),
            wedding_id=me.wedding_id,
            fingerprint=current,
            content=sharing.content(db, me.wedding),
            approved_by=me.user_id,
            approved_at=now(),
        )
    )
    record(db, me, "invitations", "approved the invitation")
    return _invitation(db, me)


def _ready(db: sa.Connection, me: Membership, household_id: str) -> tuple[Row, Row]:
    """Return a household that may be sent the invitation, and the approval."""
    household = mine(db, me, households, household_id, "household")
    approval = sharing.current_approval(db, me.wedding)
    if not approval:
        raise conflict("Approve the invitation before you share it.")
    if household["no_more_messages"]:
        raise conflict("This household asked for no more messages.")
    return household, approval


def _whatsapp(phone: str, message: str) -> str:
    # Without a number, WhatsApp asks who to send it to.
    return f"https://wa.me/{phone}?text={quote(message, safe='')}"


@router.post("/weddings/{wedding_id}/guests/{household_id}/link")
def get_share_link(
    household_id: str, wanted: ShareRequest, me: Planner, db: Db
) -> ShareLink:
    """Get a household's own link, and a message to send from your WhatsApp."""
    household, _ = _ready(db, me, household_id)
    if household["link_revoked_at"]:
        raise conflict("This household's link is turned off. Make a new one first.")
    if household_id in sharing.last_shares(db, me.wedding_id) and not wanted.again:
        raise Problem(
            409, "already_shared", "You've already shared this. Share it again?"
        )
    secret = guest_secret(household_id, household["link_salt"])
    url = f"{settings.app_url}/i#{secret}"
    message = MESSAGES[household["language"]].format(
        name=household["name"], couple=_couple(me.wedding, household), url=url
    )
    return ShareLink(
        url=url, message=message, whatsapp_url=_whatsapp(household["phone"], message)
    )


def _couple(wedding: Row, household: Row) -> str:
    word = "और" if household["language"] == "hi" else "and"
    return f"{wedding['partner_one']} {word} {wedding['partner_two']}"


@router.post("/weddings/{wedding_id}/guests/{household_id}/shared")
def mark_shared(household_id: str, me: Planner, db: Db) -> GuestList:
    """Note that you sent it. This is your own mark, not proof that it arrived."""
    _, approval = _ready(db, me, household_id)
    db.execute(
        shares.insert().values(
            id=new_id(),
            wedding_id=me.wedding_id,
            household_id=household_id,
            approval_id=approval["id"],
            shared_by=me.user_id,
            shared_at=now(),
        )
    )
    record(db, me, "invitations", "shared an invitation")
    return read_guests(db, me.wedding_id)


@router.delete("/weddings/{wedding_id}/guests/{household_id}/shared")
def unmark_shared(household_id: str, me: Planner, db: Db) -> GuestList:
    """Take back the last mark, if you didn't send it after all."""
    mine(db, me, households, household_id, "household")
    last = sharing.last_shares(db, me.wedding_id).get(household_id)
    if last:
        db.execute(shares.delete().where(shares.c.id == last["id"]))
    record(db, me, "invitations", "took back a mark that an invitation was shared")
    return read_guests(db, me.wedding_id)


@router.post("/weddings/{wedding_id}/guests/{household_id}/link/replace")
def replace_guest_link(household_id: str, me: Planner, db: Db) -> GuestList:
    """Give a household a new link. The old one stops working at once."""
    mine(db, me, households, household_id, "household")
    db.execute(
        households.update()
        .where(households.c.id == household_id)
        .values(**new_link(household_id))
    )
    # It hasn't been sent the new link yet.
    db.execute(shares.delete().where(shares.c.household_id == household_id))
    record(db, me, "invitations", "replaced a household's link")
    return read_guests(db, me.wedding_id)


@router.delete("/weddings/{wedding_id}/guests/{household_id}/link")
def turn_off_guest_link(household_id: str, me: Planner, db: Db) -> GuestList:
    """Stop a household's link from working."""
    mine(db, me, households, household_id, "household")
    db.execute(
        households.update()
        .where(households.c.id == household_id)
        .values(link_revoked_at=now())
    )
    record(db, me, "invitations", "turned off a household's link")
    return read_guests(db, me.wedding_id)
