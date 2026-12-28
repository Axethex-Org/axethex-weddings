"""Who is making a request, from a Supabase access token."""

from dataclasses import dataclass, field
from datetime import timedelta
from functools import lru_cache
from typing import Annotated, Any

import jwt
import sqlalchemy as sa
from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from backend.config import settings
from backend.db import Db, insert_new, now, one
from backend.errors import Problem
from backend.tables import profiles, sessions

SEEN_EVERY = timedelta(minutes=5)
COLOURS = ("violet", "coral", "sunshine", "mint")
bearer = HTTPBearer(auto_error=False)


@dataclass(frozen=True)
class User:
    id: str
    session_id: str
    email: str = field(repr=False)
    token: str = field(repr=False)


@lru_cache
def _keys() -> jwt.PyJWKClient:
    url = f"{settings.supabase_url}/auth/v1/.well-known/jwks.json"
    return jwt.PyJWKClient(url, timeout=10)


def signing_key(token: str) -> Any:
    """Return the public key that signed a token."""
    return _keys().get_signing_key_from_jwt(token).key


def _signed_out() -> Problem:
    return Problem(401, "signed_out", "Please sign in to continue.")


def _claims(token: str) -> dict[str, Any]:
    try:
        return jwt.decode(
            token,
            signing_key(token),
            algorithms=["ES256", "RS256"],
            audience="authenticated",
            issuer=f"{settings.supabase_url}/auth/v1",
            leeway=10,
            options={"require": ["exp", "sub", "session_id"]},
        )
    except jwt.PyJWTError as error:
        raise _signed_out() from error


def _start_session(db: sa.Connection, claims: dict[str, Any], device: str) -> None:
    user_id = claims["sub"]
    if not one(db, sa.select(profiles).where(profiles.c.user_id == user_id)):
        given = str(claims.get("user_metadata", {}).get("display_name", "")).strip()
        name = given or str(claims.get("email", "")).split("@")[0] or "Family member"
        insert_new(
            db,
            profiles,
            user_id=user_id,
            display_name=name[:60],
            colour=COLOURS[sum(user_id.encode()) % len(COLOURS)],
            created_at=now(),
        )
    insert_new(
        db,
        sessions,
        id=claims["session_id"],
        user_id=user_id,
        device=device[:200],
        created_at=now(),
        last_seen_at=now(),
    )


def current_user(
    request: Request,
    db: Db,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
) -> User:
    """Return the signed-in person, or refuse the request."""
    if not credentials:
        raise _signed_out()
    token = credentials.credentials
    claims = _claims(token)
    user = User(
        id=claims["sub"],
        session_id=claims["session_id"],
        email=str(claims.get("email", "")).lower(),
        token=token,
    )
    session = one(db, sa.select(sessions).where(sessions.c.id == user.session_id))
    if not session:
        _start_session(db, claims, request.headers.get("user-agent", ""))
    elif session["revoked_at"]:
        raise _signed_out()
    elif now() - session["last_seen_at"] > SEEN_EVERY:
        db.execute(
            sessions.update()
            .where(sessions.c.id == user.session_id)
            .values(last_seen_at=now())
        )
    deleted = db.scalar(
        sa.select(profiles.c.deleted_at).where(profiles.c.user_id == user.id)
    )
    if deleted:
        raise _signed_out()
    return user


SignedIn = Annotated[User, Depends(current_user, scope="function")]
