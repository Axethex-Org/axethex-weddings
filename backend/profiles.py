"""Your profile, your sessions and your feedback."""

from datetime import datetime
from typing import Annotated, Literal

import sqlalchemy as sa
from fastapi import APIRouter
from pydantic import BaseModel, Field, StringConstraints

from backend import accounts
from backend.auth import SignedIn
from backend.config import settings
from backend.db import Db, many, new_id, now, one
from backend.errors import conflict, not_found
from backend.fields import ShortWords, TimeZone, Words
from backend.limits import limit
from backend.tables import (
    feedback,
    memberships,
    muted_notifications,
    profiles,
    sessions,
    wedding_name,
    weddings,
)
from backend.weddings import may_start

FORMER = "Former member"
Colour = Literal["violet", "coral", "sunshine", "mint"]
Name = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)
]
router = APIRouter()


class ProfileDetails(BaseModel):
    display_name: Name
    colour: Colour
    language: Literal["en", "hi"] = "en"
    time_zone: TimeZone | Literal[""] = ""


class Profile(ProfileDetails):
    user_id: str
    can_start_weddings: bool


class Session(BaseModel):
    id: str
    device: str
    created_at: datetime
    last_seen_at: datetime
    current: bool


class PublicConfig(BaseModel):
    environment: str
    supabase_url: str
    supabase_publishable_key: str


class Feedback(BaseModel):
    page: ShortWords
    text: Words = Field(min_length=1)


class MyPlace(BaseModel):
    wedding: str
    role: str
    status: str
    joined_at: datetime


class MyMessage(BaseModel):
    text: str
    created_at: datetime


class MyData(BaseModel):
    profile: Profile
    email: str
    weddings: list[MyPlace]
    feedback: list[MyMessage]
    sessions: list[Session]


@router.get("/config")
def get_config() -> PublicConfig:
    """Get the public settings that the pages need."""
    return PublicConfig(
        environment=settings.environment,
        supabase_url=settings.supabase_url,
        supabase_publishable_key=settings.supabase_publishable_key,
    )


@router.get("/me")
def get_profile(user: SignedIn, db: Db) -> Profile:
    """Get your profile."""
    row = one(db, sa.select(profiles).where(profiles.c.user_id == user.id))
    return Profile.model_validate(
        {**(row or {}), "can_start_weddings": may_start(db, user)}
    )


@router.put("/me")
def update_profile(details: ProfileDetails, user: SignedIn, db: Db) -> Profile:
    """Change your profile."""
    db.execute(
        profiles.update()
        .where(profiles.c.user_id == user.id)
        .values(**details.model_dump())
    )
    return Profile(
        user_id=user.id, can_start_weddings=may_start(db, user), **details.model_dump()
    )


@router.get("/me/sessions")
def list_sessions(user: SignedIn, db: Db) -> list[Session]:
    """List the places you're signed in."""
    rows = many(
        db,
        sa.select(sessions)
        .where(sessions.c.user_id == user.id, sessions.c.revoked_at.is_(None))
        .order_by(sessions.c.last_seen_at.desc())
        .limit(50),
    )
    return [
        Session.model_validate({**row, "current": row["id"] == user.session_id})
        for row in rows
    ]


@router.delete("/me/sessions/{session_id}", status_code=204)
def end_session(session_id: str, user: SignedIn, db: Db) -> None:
    """Sign out of one place."""
    ended = db.execute(
        sessions.update()
        .where(sessions.c.id == session_id, sessions.c.user_id == user.id)
        .values(revoked_at=now())
    )
    if not ended.rowcount:
        raise not_found("session")


@router.delete("/me", status_code=204)
def delete_account(user: SignedIn, db: Db) -> None:
    """Delete your account. Your name goes, and what you added stays with the family."""
    leading = db.scalars(
        sa.select(wedding_name)
        .join(memberships)
        .where(
            memberships.c.user_id == user.id,
            memberships.c.role == "organiser",
            memberships.c.status == "active",
            weddings.c.deleted_at.is_(None),
        )
    ).all()
    if leading:
        raise conflict(
            "Hand over or delete the weddings you organise first: " + ", ".join(leading)
        )
    db.execute(
        muted_notifications.delete().where(muted_notifications.c.user_id == user.id)
    )
    db.execute(
        memberships.update()
        .where(memberships.c.user_id == user.id, memberships.c.status == "active")
        .values(status="left", ended_at=now())
    )
    db.execute(
        sessions.update()
        .where(sessions.c.user_id == user.id)
        .values(revoked_at=now(), device="")
    )
    db.execute(
        profiles.update()
        .where(profiles.c.user_id == user.id)
        .values(
            display_name=FORMER,
            time_zone="",
            deleted_at=now(),
            email_token=None,
        )
    )
    # Last, so a failure here undoes everything above.
    accounts.delete(user.id)


@router.post("/feedback", status_code=204)
def send_feedback(message: Feedback, user: SignedIn, db: Db) -> None:
    """Tell the AxeThex Weddings team something."""
    limit("feedback", user.id, 10, 3600)
    db.execute(
        feedback.insert().values(
            id=new_id(), user_id=user.id, created_at=now(), **message.model_dump()
        )
    )


@router.get("/me/export")
def export_my_data(user: SignedIn, db: Db) -> MyData:
    """Get a copy of what we keep about you."""
    limit("export", user.id, 10, 3600)
    places = many(
        db,
        sa.select(
            wedding_name.label("wedding"),
            memberships.c.role,
            memberships.c.status,
            memberships.c.joined_at,
        )
        .join(weddings)
        .where(memberships.c.user_id == user.id)
        .order_by(memberships.c.joined_at),
    )
    messages = many(
        db,
        sa.select(feedback.c.text, feedback.c.created_at).where(
            feedback.c.user_id == user.id
        ),
    )
    return MyData.model_validate(
        {
            "profile": get_profile(user, db),
            "email": user.email,
            "weddings": places,
            "feedback": messages,
            "sessions": list_sessions(user, db),
        }
    )
