"""Who is in a wedding, and the invitations that let them in."""

from datetime import datetime, timedelta
from typing import Annotated, Literal

import sqlalchemy as sa
from fastapi import APIRouter, Request
from pydantic import BaseModel, StringConstraints

from backend import mail
from backend.access import Member, Membership, Organiser, Role
from backend.activity import everyone, mention, notify, record
from backend.auth import SignedIn
from backend.config import settings
from backend.db import Db, Row, count, insert_new, many, new_id, now, one
from backend.errors import Problem, conflict, not_allowed, not_found
from backend.limits import client_ip, limit
from backend.links import Secret, hashed, new_secret
from backend.tables import (
    member_invitations,
    memberships,
    profiles,
    weddings,
)

GivenRole = Literal["coordinator", "contributor"]
LINK_LASTS = timedelta(days=14)
EMAILS_A_DAY = 20
# Our email service has a daily limit, which signing up needs too.
EVERYONES_EMAILS_A_DAY = 60
Address = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True,
        to_lower=True,
        max_length=254,
        pattern=r"^[^\s@<>,;:\"()\[\]\\]+@[^\s@<>,;:\"()\[\]\\]+\.[^\s@<>,;:\"()\[\]\\]+$",
    ),
]
router = APIRouter()


class Person(BaseModel):
    user_id: str
    display_name: str
    colour: str
    role: Role
    status: Literal["active", "left", "removed"]
    joined_at: datetime


class RoleChange(BaseModel):
    role: GivenRole


class LinkInvitation(BaseModel):
    role: GivenRole = "contributor"


class Handover(BaseModel):
    user_id: str


class MemberInvitation(BaseModel):
    id: str
    created_at: datetime
    expires_at: datetime
    role: GivenRole
    email: str | None = None


class EmailInvitation(LinkInvitation):
    email: Address


class NewMemberInvitation(MemberInvitation):
    token: str


class InvitationToken(BaseModel):
    token: Secret


class Preview(BaseModel):
    wedding_name: str
    organiser_name: str
    role: GivenRole
    member_count: int


class Joined(BaseModel):
    wedding_id: str


@router.get("/weddings/{wedding_id}/members")
def list_members(me: Member, db: Db) -> list[Person]:
    """List the people in a wedding, including those who've left."""
    rows = many(
        db,
        sa.select(memberships, profiles.c.display_name, profiles.c.colour)
        .join(profiles)
        .where(memberships.c.wedding_id == me.wedding_id)
        .order_by(memberships.c.join_order),
    )
    return [Person.model_validate(row) for row in rows]


def _find(db: sa.Connection, wedding_id: str, user_id: str) -> Row:
    row = one(
        db,
        sa.select(memberships, profiles.c.display_name)
        .join(profiles)
        .where(
            memberships.c.wedding_id == wedding_id,
            memberships.c.user_id == user_id,
            memberships.c.status == "active",
        ),
    )
    if not row:
        raise not_found("member")
    return row


def _set(db: sa.Connection, wedding_id: str, user_id: str, **values: object) -> None:
    db.execute(
        memberships.update()
        .where(memberships.c.wedding_id == wedding_id, memberships.c.user_id == user_id)
        .values(**values)
    )


@router.put("/weddings/{wedding_id}/members/{user_id}/role", status_code=204)
def change_role(user_id: str, change: RoleChange, me: Organiser, db: Db) -> None:
    """Make someone a coordinator or a contributor."""
    _find(db, me.wedding_id, user_id)
    if user_id == me.user_id:
        raise conflict("Hand over the wedding to change your own role.")
    _set(db, me.wedding_id, user_id, role=change.role)
    record(db, me, "members", f"made {mention(user_id)} a {change.role}")


@router.post("/weddings/{wedding_id}/handover", status_code=204)
def hand_over(handover: Handover, me: Organiser, db: Db) -> None:
    """Make someone else the organiser. You become a coordinator."""
    _find(db, me.wedding_id, handover.user_id)
    if handover.user_id == me.user_id:
        raise conflict("You're already the organiser.")
    _set(db, me.wedding_id, me.user_id, role="coordinator")
    _set(db, me.wedding_id, handover.user_id, role="organiser")
    record(db, me, "members", f"handed the wedding over to {mention(handover.user_id)}")
    notify(db, me, "members", [handover.user_id], "made you the organiser")


@router.delete("/weddings/{wedding_id}/members/{user_id}", status_code=204)
def remove_member(user_id: str, me: Organiser, db: Db) -> None:
    """Remove someone from a wedding. What they added stays."""
    person = _find(db, me.wedding_id, user_id)
    if user_id == me.user_id:
        raise conflict("Use “Leave wedding” to remove yourself.")
    if person["role"] == "organiser":
        raise not_allowed("The organiser can't be removed.")
    _set(
        db, me.wedding_id, user_id, role="contributor", status="removed", ended_at=now()
    )
    record(db, me, "members", f"removed {mention(user_id)}")


@router.post("/weddings/{wedding_id}/leave", status_code=204)
def leave_wedding(me: Member, db: Db) -> None:
    """Leave a wedding."""
    if me.role == "organiser":
        raise conflict("Hand over the wedding to someone else before you leave.")
    record(db, me, "members", "left the wedding")
    _set(
        db, me.wedding_id, me.user_id, role="contributor", status="left", ended_at=now()
    )


@router.post("/weddings/{wedding_id}/member-invitations", status_code=201)
def create_member_invitation(
    new: LinkInvitation, me: Organiser, db: Db
) -> NewMemberInvitation:
    """Create a link for relatives. Its token is shown only this once."""
    limit("invite", me.user_id, 20, 3600)
    made = _invite(db, me, new.role)
    record(db, me, "members", "created an invitation link")
    return made


def _invite(
    db: sa.Connection, me: Membership, role: GivenRole, email: str | None = None
) -> NewMemberInvitation:
    token = new_secret()
    values = {
        "id": new_id(),
        "role": role,
        "created_at": now(),
        "expires_at": now() + LINK_LASTS,
        "email": email,
    }
    db.execute(
        member_invitations.insert().values(
            wedding_id=me.wedding_id,
            token_hash=hashed(token),
            created_by=me.user_id,
            **values,
        )
    )
    return NewMemberInvitation.model_validate({**values, "token": token})


def _check_email_limits(db: sa.Connection, me: Membership) -> None:
    """Keep our invitations from being used to send spam."""
    today = (
        member_invitations.c.email.is_not(None),
        member_invitations.c.created_at > _yesterday(),
    )
    mine = member_invitations.c.created_by == me.user_id
    if (
        count(db, member_invitations, mine, *today) >= EMAILS_A_DAY
        or count(db, member_invitations, *today) >= EVERYONES_EMAILS_A_DAY
    ):
        message = "That's all the emails for today. You can still copy a link."
        raise Problem(429, "too_many", message)


def _named(wedding: Row) -> str:
    return f"{wedding['partner_one']} & {wedding['partner_two']}"


def _yesterday() -> datetime:
    return now() - timedelta(days=1)


@router.post("/weddings/{wedding_id}/member-invitations/email", status_code=201)
def email_member_invitation(
    new: EmailInvitation, me: Organiser, db: Db
) -> MemberInvitation:
    """Email someone an invitation that works once. It replaces any they had."""
    limit("invite", me.user_id, 20, 3600)
    _check_email_limits(db, me)
    db.execute(
        member_invitations.update()
        .where(
            member_invitations.c.wedding_id == me.wedding_id,
            member_invitations.c.email == new.email,
            member_invitations.c.used_at.is_(None),
            member_invitations.c.revoked_at.is_(None),
        )
        .values(revoked_at=now())
    )
    made = _invite(db, me, new.role, new.email)
    name = db.scalar(
        sa.select(profiles.c.display_name).where(profiles.c.user_id == me.user_id)
    )
    record(db, me, "members", "sent an invitation by email")
    try:
        mail.send(
            mail.Email(
                to=new.email,
                subject=f"{name} has invited you to {_named(me.wedding)}",
                lines=[
                    f"{name} is planning a wedding on AxeThex Weddings and would "
                    "like your help.",
                    "You can see what it's about before you decide. The link is only "
                    f"for you, and works until {made.expires_at:%-d %B}.",
                ],
                action="See the invitation",
                url=f"{settings.app_url}/join#{made.token}",
                footer="If you don't know this person, ignore this email. Nothing "
                "happens unless you join.",
            )
        )
    except mail.NotSent as error:
        message = "We couldn't send that email. Check the address, or copy a link."
        raise Problem(502, "not_sent", message) from error
    return MemberInvitation.model_validate(made.model_dump(exclude={"token"}))


@router.get("/weddings/{wedding_id}/member-invitations")
def list_member_invitations(me: Organiser, db: Db) -> list[MemberInvitation]:
    """List the links that still work."""
    rows = many(
        db,
        sa.select(member_invitations)
        .where(
            member_invitations.c.wedding_id == me.wedding_id,
            member_invitations.c.revoked_at.is_(None),
            member_invitations.c.used_at.is_(None),
            member_invitations.c.expires_at > now(),
        )
        .order_by(member_invitations.c.created_at.desc()),
    )
    return [MemberInvitation.model_validate(row) for row in rows]


@router.delete(
    "/weddings/{wedding_id}/member-invitations/{invitation_id}", status_code=204
)
def revoke_member_invitation(invitation_id: str, me: Organiser, db: Db) -> None:
    """Stop a link from working."""
    revoked = db.execute(
        member_invitations.update()
        .where(
            member_invitations.c.id == invitation_id,
            member_invitations.c.wedding_id == me.wedding_id,
            member_invitations.c.revoked_at.is_(None),
        )
        .values(revoked_at=now())
    )
    if not revoked.rowcount:
        raise not_found("invitation")
    record(db, me, "members", "turned off an invitation link")


def _open_invitation(db: sa.Connection, token: str, user_id: str = "") -> Row:
    """Return the wedding that a link opens. A used one still works for its user."""
    row = one(
        db,
        sa.select(
            weddings,
            member_invitations.c.created_at.label("invited_at"),
            member_invitations.c.expires_at,
            member_invitations.c.revoked_at,
            member_invitations.c.email.label("invited_email"),
            member_invitations.c.role.label("invited_role"),
            member_invitations.c.used_at,
        )
        .join(member_invitations, member_invitations.c.wedding_id == weddings.c.id)
        .where(
            member_invitations.c.token_hash == hashed(token),
            weddings.c.deleted_at.is_(None),
        ),
    )
    if not row:
        message = "This link isn't right. Check that you copied all of it."
        raise Problem(404, "bad_link", message)
    if row["revoked_at"]:
        message = "This link has been turned off. Ask the organiser for a new one."
        raise Problem(410, "link_revoked", message)
    if row["used_at"] and user_id not in everyone(db, row["id"]):
        message = "This invitation has been used. Ask the organiser for a new one."
        raise Problem(410, "link_used", message)
    if row["expires_at"] <= now():
        message = "This link has expired. Ask the organiser for a new one."
        raise Problem(410, "link_expired", message)
    return row


@router.post("/member-invitations/preview")
def preview_member_invitation(
    link: InvitationToken, request: Request, db: Db
) -> Preview:
    """See what a wedding is before joining. This needs no account."""
    limit("preview", client_ip(request), 60, 60)
    wedding = _open_invitation(db, link.token)
    name = db.scalar(
        sa.select(profiles.c.display_name)
        .join(memberships)
        .where(
            memberships.c.wedding_id == wedding["id"], memberships.c.role == "organiser"
        )
    )
    return Preview(
        wedding_name=_named(wedding),
        organiser_name=name or "",
        role=wedding["invited_role"],
        member_count=len(everyone(db, wedding["id"])),
    )


@router.post("/member-invitations/accept")
def accept_member_invitation(link: InvitationToken, user: SignedIn, db: Db) -> Joined:
    """Join a wedding. Joining twice is the same as joining once."""
    limit("accept", user.id, 20, 60)
    wedding = _open_invitation(db, link.token, user.id)
    place = one(
        db,
        sa.select(memberships).where(
            memberships.c.wedding_id == wedding["id"], memberships.c.user_id == user.id
        ),
    )
    if place and place["status"] == "active":
        return Joined(wedding_id=wedding["id"])
    if place:
        if place["status"] == "removed" and wedding["invited_at"] <= place["ended_at"]:
            raise not_allowed("Ask the organiser for a new link to join again.")
        joined = {
            "status": "active",
            "ended_at": None,
            "joined_at": now(),
            "role": wedding["invited_role"],
        }
        _set(db, wedding["id"], user.id, **joined)
    else:
        order = count(db, memberships, memberships.c.wedding_id == wedding["id"]) + 1
        values = {"wedding_id": wedding["id"], "user_id": user.id, "join_order": order}
        values["role"] = wedding["invited_role"]
        if not insert_new(db, memberships, joined_at=now(), **values):
            return Joined(wedding_id=wedding["id"])
    if wedding["invited_email"]:
        used = db.execute(
            member_invitations.update()
            .where(
                member_invitations.c.token_hash == hashed(link.token),
                member_invitations.c.used_at.is_(None),
            )
            .values(used_at=now())
        )
        if not used.rowcount:
            raise Problem(410, "link_used", "This invitation has just been used.")
    me = Membership(user_id=user.id, role=wedding["invited_role"], wedding=wedding)
    record(db, me, "members", "joined the wedding")
    notify(db, me, "members", everyone(db, wedding["id"]), "joined the wedding")
    return Joined(wedding_id=wedding["id"])
