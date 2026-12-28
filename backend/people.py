"""People who help, who does what at each ceremony, and what each one needs."""

from typing import Literal

import sqlalchemy as sa
from fastapi import APIRouter
from pydantic import BaseModel

from backend.access import Member, Membership, Planner, mine
from backend.activity import record
from backend.db import Db, count, many, new_id
from backend.errors import conflict, invalid
from backend.fields import Line, ShortWords, Words
from backend.tables import ceremonies, ceremony_items, ceremony_roles, people

MOST = 500
router = APIRouter()


class PersonDetails(BaseModel):
    """Someone the family knows. They need no account."""

    name: Line
    relationship: ShortWords = ""
    notes: Words = ""


class Helper(PersonDetails):
    id: str


class NewRole(BaseModel):
    ceremony_id: str
    role: Line
    person_id: str | None = None


class RoleDecision(BaseModel):
    """Who takes a role. It stays only a possibility until someone confirms it."""

    role: Line
    person_id: str | None = None
    status: Literal["possible", "confirmed"] = "possible"


class CeremonyRole(RoleDecision):
    id: str
    ceremony_id: str


class NewItem(BaseModel):
    ceremony_id: str
    kind: Literal["material", "preparation"] = "material"
    title: Line


class ItemChange(BaseModel):
    title: Line
    done: bool


class CeremonyItem(NewItem):
    id: str
    done: bool


class Preparations(BaseModel):
    people: list[Helper]
    roles: list[CeremonyRole]
    items: list[CeremonyItem]


def _room(db: sa.Connection, me: Membership, table: sa.Table) -> None:
    if count(db, table, table.c.wedding_id == me.wedding_id) >= MOST:
        raise conflict("That's as many as one wedding can hold.")


def _all(db: sa.Connection, me: Membership) -> Preparations:
    def rows(table: sa.Table, order: sa.ColumnElement[str]) -> list[object]:
        here = table.c.wedding_id == me.wedding_id
        return [*many(db, sa.select(table).where(here).order_by(order, table.c.id))]

    return Preparations.model_validate(
        {
            "people": rows(people, sa.func.lower(people.c.name)),
            "roles": rows(ceremony_roles, ceremony_roles.c.role),
            "items": rows(ceremony_items, ceremony_items.c.title),
        }
    )


@router.get("/weddings/{wedding_id}/preparations")
def get_preparations(me: Member, db: Db) -> Preparations:
    """Get the people, the roles and what each ceremony needs."""
    return _all(db, me)


@router.post("/weddings/{wedding_id}/people", status_code=201)
def create_person(new: PersonDetails, me: Planner, db: Db) -> Preparations:
    """Add someone, with the relationship in the family's own word."""
    _room(db, me, people)
    values = new.model_dump()
    db.execute(people.insert().values(id=new_id(), wedding_id=me.wedding_id, **values))
    record(db, me, "people", f"added {new.name}")
    return _all(db, me)


@router.put("/weddings/{wedding_id}/people/{person_id}")
def update_person(
    person_id: str, change: PersonDetails, me: Planner, db: Db
) -> Preparations:
    """Change someone's details."""
    mine(db, me, people, person_id, "person")
    db.execute(
        people.update().where(people.c.id == person_id).values(**change.model_dump())
    )
    record(db, me, "people", f"updated {change.name}")
    return _all(db, me)


@router.delete("/weddings/{wedding_id}/people/{person_id}")
def delete_person(person_id: str, me: Planner, db: Db) -> Preparations:
    """Remove someone. Their roles become open again."""
    row = mine(db, me, people, person_id, "person")
    db.execute(
        ceremony_roles.update()
        .where(ceremony_roles.c.person_id == person_id)
        .values(person_id=None, status="possible")
    )
    db.execute(people.delete().where(people.c.id == person_id))
    record(db, me, "people", f"removed {row['name']}")
    return _all(db, me)


def _check(db: sa.Connection, me: Membership, person_id: str | None) -> None:
    if person_id:
        mine(db, me, people, person_id, "person")


@router.post("/weddings/{wedding_id}/roles", status_code=201)
def create_role(new: NewRole, me: Planner, db: Db) -> Preparations:
    """Add a role to a ceremony. Anyone can be given any role."""
    ceremony = mine(db, me, ceremonies, new.ceremony_id, "ceremony")
    _check(db, me, new.person_id)
    _room(db, me, ceremony_roles)
    db.execute(
        ceremony_roles.insert().values(
            id=new_id(), wedding_id=me.wedding_id, **new.model_dump()
        )
    )
    record(db, me, "people", f"added a role to “{ceremony['name']}”")
    return _all(db, me)


@router.put("/weddings/{wedding_id}/roles/{role_id}")
def update_role(
    role_id: str, change: RoleDecision, me: Planner, db: Db
) -> Preparations:
    """Say who might take a role, or confirm that they will."""
    mine(db, me, ceremony_roles, role_id, "role")
    _check(db, me, change.person_id)
    if change.status == "confirmed" and not change.person_id:
        raise invalid("Choose who takes this role before you confirm it.")
    db.execute(
        ceremony_roles.update()
        .where(ceremony_roles.c.id == role_id)
        .values(**change.model_dump())
    )
    done = "confirmed" if change.status == "confirmed" else "changed"
    record(db, me, "people", f"{done} who takes the role “{change.role}”")
    return _all(db, me)


@router.delete("/weddings/{wedding_id}/roles/{role_id}")
def delete_role(role_id: str, me: Planner, db: Db) -> Preparations:
    """Remove a role from a ceremony."""
    row = mine(db, me, ceremony_roles, role_id, "role")
    db.execute(ceremony_roles.delete().where(ceremony_roles.c.id == role_id))
    record(db, me, "people", f"removed the role “{row['role']}”")
    return _all(db, me)


@router.post("/weddings/{wedding_id}/items", status_code=201)
def create_item(new: NewItem, me: Member, db: Db) -> Preparations:
    """Add something that a ceremony needs. Anyone in the wedding can."""
    ceremony = mine(db, me, ceremonies, new.ceremony_id, "ceremony")
    _room(db, me, ceremony_items)
    db.execute(
        ceremony_items.insert().values(
            id=new_id(), wedding_id=me.wedding_id, **new.model_dump()
        )
    )
    record(db, me, "tasks", f"added “{new.title}” to “{ceremony['name']}”")
    return _all(db, me)


@router.put("/weddings/{wedding_id}/items/{item_id}")
def update_item(item_id: str, change: ItemChange, me: Member, db: Db) -> Preparations:
    """Rename something, or mark it as ready."""
    row = mine(db, me, ceremony_items, item_id, "item")
    db.execute(
        ceremony_items.update()
        .where(ceremony_items.c.id == item_id)
        .values(**change.model_dump())
    )
    if change.done != row["done"]:
        state = "ready" if change.done else "not ready"
        record(db, me, "tasks", f"marked “{change.title}” as {state}")
    else:
        record(db, me, "tasks", f"updated “{change.title}”")
    return _all(db, me)


@router.delete("/weddings/{wedding_id}/items/{item_id}")
def delete_item(item_id: str, me: Member, db: Db) -> Preparations:
    """Remove something from a ceremony's list."""
    row = mine(db, me, ceremony_items, item_id, "item")
    db.execute(ceremony_items.delete().where(ceremony_items.c.id == item_id))
    record(db, me, "tasks", f"removed “{row['title']}”")
    return _all(db, me)
