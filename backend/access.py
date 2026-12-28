"""What someone may do in a wedding. Every wedding operation goes through here."""

from dataclasses import dataclass
from typing import Annotated, Any, Literal

import sqlalchemy as sa
from fastapi import Depends, Request

from backend.auth import SignedIn
from backend.db import Db, Row, one
from backend.errors import conflict, not_allowed, not_found
from backend.tables import memberships, weddings

Role = Literal["organiser", "coordinator", "contributor"]


@dataclass(frozen=True)
class Membership:
    user_id: str
    role: Role
    wedding: Row

    @property
    def wedding_id(self) -> str:
        """The wedding this is for."""
        return self.wedding["id"]

    @property
    def plans(self) -> bool:
        """Whether they are the organiser or a coordinator."""
        return self.role in ("organiser", "coordinator")


def member(wedding_id: str, user: SignedIn, db: Db, request: Request) -> Membership:
    """Return someone's place in a wedding, or 'not found' if they have none.

    Changes to a wedding wait for each other, so two people can't undo or repeat
    each other's work halfway. Reading never waits.
    """
    query = (
        sa.select(weddings, memberships.c.role)
        .join(memberships)
        .where(
            weddings.c.id == wedding_id,
            weddings.c.deleted_at.is_(None),
            memberships.c.user_id == user.id,
            memberships.c.status == "active",
        )
    )
    if request.method != "GET":
        query = query.with_for_update(of=weddings)
    row = one(db, query)
    if not row:
        raise not_found("wedding")
    return Membership(user_id=user.id, role=row["role"], wedding=row)


Member = Annotated[Membership, Depends(member, scope="function")]


def planner(me: Member) -> Membership:
    """Return the organiser or a coordinator."""
    if not me.plans:
        raise not_allowed("Only the organiser or a coordinator can do that.")
    return me


def organiser(me: Member) -> Membership:
    """Return the organiser."""
    if me.role != "organiser":
        raise not_allowed("Only the organiser can do that.")
    return me


Planner = Annotated[Membership, Depends(planner, scope="function")]
Organiser = Annotated[Membership, Depends(organiser, scope="function")]


def mine(
    db: sa.Connection, me: Membership, table: sa.Table, row_id: str, what: str
) -> Row:
    """Return a row of this wedding, or 'not found' for any other."""
    row = one(
        db,
        sa.select(table).where(
            table.c.id == row_id, table.c.wedding_id == me.wedding_id
        ),
    )
    if not row:
        raise not_found(what)
    return row


def save(  # noqa: PLR0913
    db: sa.Connection,
    table: sa.Table,
    row: Row,
    version: int,
    values: dict[str, Any],
    *,
    newer: Any = None,
) -> Row:
    """Change a row if nobody else has since it was read, and return it."""
    changed = db.execute(
        table.update()
        .where(table.c.id == row["id"], table.c.version == version)
        .values(version=table.c.version + 1, **values)
    )
    if not changed.rowcount:
        raise conflict("Someone else just changed this.", newer or row)
    found = one(db, sa.select(table).where(table.c.id == row["id"]))
    assert found  # noqa: S101
    return found
