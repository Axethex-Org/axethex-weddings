"""A wedding's ceremonies. Each detail is a suggestion, a question or confirmed."""

from datetime import datetime
from typing import Annotated, Any, Literal

import sqlalchemy as sa
from fastapi import APIRouter
from pydantic import BaseModel, Field, StringConstraints

from backend.access import Member, Membership, Planner, mine, save
from backend.activity import record
from backend.db import Db, Row, count, many, new_id, now
from backend.errors import conflict, invalid, not_found
from backend.fields import Line, Names, ShortWords, Words
from backend.limits import limit
from backend.tables import (
    ai_drafts,
    ceremonies,
    ceremony_dependencies,
    ceremony_details,
    ceremony_items,
    ceremony_roles,
    detail_versions,
    events,
    reviews,
    suggestion_reports,
    tasks,
)

MOST_CEREMONIES = 100
MOST_DETAILS = 40
# As many as `Names` allows.
MOST_NAMES = 20
Side = Literal["both", "one", "two"]
Kind = Literal[
    "meaning",
    "timing",
    "roles",
    "materials",
    "preparations",
    "attire",
    "food",
    "music",
    "variations",
    "other",
]
KINDS: tuple[str, ...] = (
    "meaning",
    "timing",
    "roles",
    "materials",
    "preparations",
    "attire",
    "food",
    "music",
    "variations",
    "other",
)
State = Literal["suggestion", "to_confirm", "confirmed"]
SomeWords = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)
]
router = APIRouter()


class Link(BaseModel):
    title: str
    url: str


class Detail(BaseModel):
    id: str
    kind: Kind
    state: State
    text: str
    question: str
    options: list[str]
    items: list[str]
    links: list[Link]
    told_by: str
    confirmed_by: str | None
    confirmed_at: datetime | None
    version: int


class CeremonyDetails(BaseModel):
    name: Line
    other_names: Names = []
    side: Side = "both"


class CeremonyChange(CeremonyDetails):
    status: Literal["included", "skipped"] = "included"
    version: int


class Ceremony(CeremonyDetails):
    id: str
    status: Literal["included", "skipped"]
    origin: Literal["ai", "family"]
    why: str
    position: int
    version: int
    after: list[str]
    details: list[Detail]


class NewDetail(BaseModel):
    kind: Kind
    text: SomeWords
    told_by: ShortWords = ""


class DetailChange(BaseModel):
    """The family's own words. Saving them confirms the detail."""

    text: SomeWords
    told_by: ShortWords = ""
    version: int


class DetailConfirmation(BaseModel):
    version: int


class Combination(BaseModel):
    into: str


class Order(BaseModel):
    ceremony_ids: list[str] = Field(max_length=MOST_CEREMONIES)


class After(BaseModel):
    ceremony_ids: list[str] = Field(max_length=20)


class NewReport(BaseModel):
    reason: Literal["wrong", "hurtful", "other"]
    words: Words = ""


class DetailVersion(BaseModel):
    version: int
    state: State
    text: str
    question: str
    changed_by: str
    changed_at: datetime


def read(db: sa.Connection, wedding_id: str, *where: Any) -> list[Ceremony]:
    """Return a wedding's ceremonies with their details, in order."""
    rows = many(
        db,
        sa.select(ceremonies)
        .where(ceremonies.c.wedding_id == wedding_id, *where)
        .order_by(ceremonies.c.position, ceremonies.c.created_at),
    )
    ids = [row["id"] for row in rows]
    details: dict[str, list[Row]] = {each: [] for each in ids}
    for detail in many(
        db,
        sa.select(ceremony_details)
        .where(ceremony_details.c.ceremony_id.in_(ids))
        # What the family confirmed comes before other ideas about the same thing.
        .order_by(
            ceremony_details.c.position,
            ceremony_details.c.state != "confirmed",
            ceremony_details.c.confirmed_at,
            ceremony_details.c.id,
        ),
    ):
        details[detail["ceremony_id"]].append(detail)
    after: dict[str, list[str]] = {each: [] for each in ids}
    for link in many(
        db,
        sa.select(ceremony_dependencies).where(
            ceremony_dependencies.c.wedding_id == wedding_id
        ),
    ):
        after.get(link["ceremony_id"], []).append(link["after_id"])
    return [
        Ceremony.model_validate(
            {**row, "details": details[row["id"]], "after": after[row["id"]]}
        )
        for row in rows
    ]


def _one(db: sa.Connection, me: Membership, ceremony_id: str) -> Ceremony:
    found = read(db, me.wedding_id, ceremonies.c.id == ceremony_id)
    if not found:
        raise not_found("ceremony")
    return found[0]


def add_ceremony(
    db: sa.Connection, me: Membership, values: dict[str, Any], origin: str
) -> str:
    """Save a new ceremony at the end of the list, and return its id."""
    here = ceremonies.c.wedding_id == me.wedding_id
    if count(db, ceremonies, here) >= MOST_CEREMONIES:
        raise conflict("That's as many ceremonies as one wedding can hold.")
    last = db.scalar(sa.select(sa.func.max(ceremonies.c.position)).where(here)) or 0
    ceremony_id = new_id()
    db.execute(
        ceremonies.insert().values(
            id=ceremony_id,
            wedding_id=me.wedding_id,
            origin=origin,
            position=last + 1,
            created_by=me.user_id,
            created_at=now(),
            **values,
        )
    )
    return ceremony_id


def add_detail(
    db: sa.Connection, me: Membership, ceremony_id: str, values: dict[str, Any]
) -> str:
    """Save a new detail, in its usual place, and return its id."""
    if count(db, ceremony_details, ceremony_details.c.ceremony_id == ceremony_id) >= (
        MOST_DETAILS
    ):
        raise conflict("That's as many details as one ceremony can hold.")
    detail_id = new_id()
    db.execute(
        ceremony_details.insert().values(
            id=detail_id,
            wedding_id=me.wedding_id,
            ceremony_id=ceremony_id,
            position=KINDS.index(values["kind"]),
            **values,
        )
    )
    return detail_id


def confirmed_by(me: Membership) -> dict[str, Any]:
    """Return the values that mark a detail as confirmed by this member."""
    return {
        "state": "confirmed",
        "question": "",
        "options": [],
        "confirmed_by": me.user_id,
        "confirmed_at": now(),
    }


def change_detail(
    db: sa.Connection, me: Membership, row: Row, version: int, values: dict[str, Any]
) -> Row:
    """Change a detail, and keep what it said before."""
    saved = save(db, ceremony_details, row, version, values)
    kept = ("kind", "state", "text", "question", "items", "told_by")
    db.execute(
        detail_versions.insert().values(
            wedding_id=me.wedding_id,
            detail_id=row["id"],
            version=row["version"],
            content={key: row[key] for key in kept},
            changed_by=me.user_id,
            changed_at=now(),
        )
    )
    return saved


@router.get("/weddings/{wedding_id}/ceremonies")
def list_ceremonies(me: Member, db: Db) -> list[Ceremony]:
    """List the wedding's ceremonies in order, including the skipped ones."""
    return read(db, me.wedding_id)


@router.post("/weddings/{wedding_id}/ceremonies", status_code=201)
def create_ceremony(new: CeremonyDetails, me: Planner, db: Db) -> Ceremony:
    """Add a ceremony by hand."""
    ceremony_id = add_ceremony(db, me, new.model_dump(), "family")
    record(db, me, "traditions", f"added “{new.name}”")
    return _one(db, me, ceremony_id)


@router.put("/weddings/{wedding_id}/ceremonies/order", status_code=204)
def order_ceremonies(order: Order, me: Planner, db: Db) -> None:
    """Put the ceremonies in order."""
    known = set(
        db.scalars(
            sa.select(ceremonies.c.id).where(ceremonies.c.wedding_id == me.wedding_id)
        )
    )
    if not set(order.ceremony_ids) <= known:
        raise not_found("ceremony")
    for position, ceremony_id in enumerate(order.ceremony_ids, start=1):
        db.execute(
            ceremonies.update()
            .where(ceremonies.c.id == ceremony_id)
            .values(position=position)
        )
    record(db, me, "calendar", "changed the order of the ceremonies")


@router.put("/weddings/{wedding_id}/ceremonies/{ceremony_id}")
def update_ceremony(
    ceremony_id: str, change: CeremonyChange, me: Planner, db: Db
) -> Ceremony:
    """Rename, include or skip a ceremony."""
    row = mine(db, me, ceremonies, ceremony_id, "ceremony")
    save(
        db,
        ceremonies,
        row,
        change.version,
        change.model_dump(exclude={"version"}),
        newer=_one(db, me, ceremony_id),
    )
    if change.status == row["status"]:
        done = "updated"
    else:
        done = "included" if change.status == "included" else "set aside"
    record(db, me, "traditions", f"{done} “{change.name}”")
    return _one(db, me, ceremony_id)


@router.delete("/weddings/{wedding_id}/ceremonies/{ceremony_id}", status_code=204)
def delete_ceremony(ceremony_id: str, me: Planner, db: Db) -> None:
    """Delete a ceremony with its notes. Its events and tasks stay."""
    row = mine(db, me, ceremonies, ceremony_id, "ceremony")
    own = sa.select(ceremony_details.c.id).where(
        ceremony_details.c.ceremony_id == ceremony_id
    )
    db.execute(detail_versions.delete().where(detail_versions.c.detail_id.in_(own)))
    _forget_order(db, ceremony_id)
    for table in (ceremony_details, ceremony_roles, ceremony_items, reviews):
        db.execute(table.delete().where(table.c.ceremony_id == ceremony_id))
    _forget_in_drafts(db, ceremony_id)
    for table in (events, tasks):
        db.execute(
            table.update()
            .where(table.c.ceremony_id == ceremony_id)
            .values(ceremony_id=None)
        )
    db.execute(ceremonies.delete().where(ceremonies.c.id == ceremony_id))
    record(db, me, "traditions", f"deleted “{row['name']}”")


@router.post("/weddings/{wedding_id}/ceremonies/{ceremony_id}/combine")
def combine_ceremonies(
    ceremony_id: str, wanted: Combination, me: Planner, db: Db
) -> Ceremony:
    """Hold two ceremonies as one. Everything about this one moves to the other."""
    row = mine(db, me, ceremonies, ceremony_id, "ceremony")
    into = mine(db, me, ceremonies, wanted.into, "ceremony")
    if row["id"] == into["id"]:
        raise conflict("Choose another ceremony to combine it with.")
    both = ceremony_details.c.ceremony_id.in_([row["id"], into["id"]])
    if count(db, ceremony_details, both) > MOST_DETAILS:
        raise conflict("Together they have more details than one ceremony can hold.")
    for table in (
        ceremony_details,
        ceremony_roles,
        ceremony_items,
        reviews,
        events,
        tasks,
    ):
        db.execute(
            table.update()
            .where(table.c.ceremony_id == ceremony_id)
            .values(ceremony_id=into["id"])
        )
    _forget_order(db, ceremony_id)
    _forget_in_drafts(db, ceremony_id)
    names = [*into["other_names"], row["name"], *row["other_names"]]
    db.execute(
        ceremonies.update()
        .where(ceremonies.c.id == into["id"])
        .values(
            other_names=list(dict.fromkeys(names))[:MOST_NAMES],
            version=ceremonies.c.version + 1,
        )
    )
    db.execute(ceremonies.delete().where(ceremonies.c.id == ceremony_id))
    done = f"combined “{row['name']}” with “{into['name']}”"
    record(db, me, "traditions", done)
    return _one(db, me, into["id"])


def _forget_order(db: sa.Connection, ceremony_id: str) -> None:
    db.execute(
        ceremony_dependencies.delete().where(
            sa.or_(
                ceremony_dependencies.c.ceremony_id == ceremony_id,
                ceremony_dependencies.c.after_id == ceremony_id,
            )
        )
    )


def _forget_in_drafts(db: sa.Connection, ceremony_id: str) -> None:
    db.execute(
        ai_drafts.update()
        .where(ai_drafts.c.ceremony_id == ceremony_id)
        .values(ceremony_id=None, status="cleared", result=None)
    )


@router.put("/weddings/{wedding_id}/ceremonies/{ceremony_id}/after")
def set_ceremony_after(ceremony_id: str, after: After, me: Planner, db: Db) -> Ceremony:
    """Say which ceremonies come before this one."""
    mine(db, me, ceremonies, ceremony_id, "ceremony")
    everyone = {each.id: set(each.after) for each in read(db, me.wedding_id)}
    chosen = set(after.ceremony_ids)
    if not chosen <= set(everyone):
        raise not_found("ceremony")
    everyone[ceremony_id] = chosen
    if _leads_back(everyone, ceremony_id):
        raise invalid("Those ceremonies would each have to come before the other.")
    db.execute(
        ceremony_dependencies.delete().where(
            ceremony_dependencies.c.ceremony_id == ceremony_id
        )
    )
    for after_id in sorted(chosen):
        db.execute(
            ceremony_dependencies.insert().values(
                wedding_id=me.wedding_id, ceremony_id=ceremony_id, after_id=after_id
            )
        )
    record(db, me, "calendar", "changed what comes before a ceremony")
    return _one(db, me, ceremony_id)


def _leads_back(after: dict[str, set[str]], start: str) -> bool:
    seen: set[str] = set()
    waiting = list(after[start])
    while waiting:
        current = waiting.pop()
        if current == start:
            return True
        if current not in seen:
            seen.add(current)
            waiting += after.get(current, set())
    return False


@router.post("/weddings/{wedding_id}/ceremonies/{ceremony_id}/details", status_code=201)
def create_detail(ceremony_id: str, new: NewDetail, me: Member, db: Db) -> Ceremony:
    """Add a family note. Anyone in the wedding can."""
    ceremony = mine(db, me, ceremonies, ceremony_id, "ceremony")
    add_detail(db, me, ceremony_id, {**new.model_dump(), **confirmed_by(me)})
    record(db, me, "traditions", f"added a note to “{ceremony['name']}”")
    return _one(db, me, ceremony_id)


def _detail(db: sa.Connection, me: Membership, ceremony_id: str, detail_id: str) -> Row:
    row = mine(db, me, ceremony_details, detail_id, "detail")
    if row["ceremony_id"] != ceremony_id:
        raise not_found("detail")
    return row


@router.put("/weddings/{wedding_id}/ceremonies/{ceremony_id}/details/{detail_id}")
def update_detail(
    ceremony_id: str, detail_id: str, change: DetailChange, me: Planner, db: Db
) -> Ceremony:
    """Write the family's own version of a detail, which confirms it."""
    row = _detail(db, me, ceremony_id, detail_id)
    values = {"text": change.text, "told_by": change.told_by, **confirmed_by(me)}
    if change.text != row["text"]:
        # The list and the sources belonged to the words that were replaced.
        values |= {"links": [], "items": []}
    change_detail(db, me, row, change.version, values)
    record(db, me, "traditions", "confirmed how the family does something")
    return _one(db, me, ceremony_id)


@router.post(
    "/weddings/{wedding_id}/ceremonies/{ceremony_id}/details/{detail_id}/confirm"
)
def confirm_detail(
    ceremony_id: str, detail_id: str, chosen: DetailConfirmation, me: Planner, db: Db
) -> Ceremony:
    """Confirm a suggestion as it is."""
    row = _detail(db, me, ceremony_id, detail_id)
    if row["state"] == "to_confirm":
        raise invalid("Answer the question first.")
    if row["state"] == "suggestion":
        change_detail(db, me, row, chosen.version, confirmed_by(me))
        record(db, me, "traditions", "confirmed a suggestion")
    return _one(db, me, ceremony_id)


@router.delete(
    "/weddings/{wedding_id}/ceremonies/{ceremony_id}/details/{detail_id}",
    status_code=204,
)
def delete_detail(ceremony_id: str, detail_id: str, me: Planner, db: Db) -> None:
    """Delete a detail, with its earlier versions."""
    row = _detail(db, me, ceremony_id, detail_id)
    db.execute(detail_versions.delete().where(detail_versions.c.detail_id == row["id"]))
    db.execute(ceremony_details.delete().where(ceremony_details.c.id == row["id"]))
    record(db, me, "traditions", "deleted a note")


@router.get(
    "/weddings/{wedding_id}/ceremonies/{ceremony_id}/details/{detail_id}/versions"
)
def list_detail_versions(
    ceremony_id: str, detail_id: str, me: Member, db: Db
) -> list[DetailVersion]:
    """List what a detail said before, newest first."""
    _detail(db, me, ceremony_id, detail_id)
    rows = many(
        db,
        sa.select(detail_versions)
        .where(detail_versions.c.detail_id == detail_id)
        .order_by(detail_versions.c.id.desc())
        .limit(50),
    )
    return [DetailVersion.model_validate({**row, **row["content"]}) for row in rows]


@router.post("/weddings/{wedding_id}/ceremonies/{ceremony_id}/report", status_code=204)
def report_ceremony(ceremony_id: str, new: NewReport, me: Member, db: Db) -> None:
    """Report a suggestion that is wrong or hurtful. Our team reads it."""
    limit("report", me.user_id, 20, 3600)
    ceremony = mine(db, me, ceremonies, ceremony_id, "ceremony")
    if ceremony["origin"] != "ai":
        raise invalid("This came from your family, not from AI.")
    suggested = db.scalars(
        sa.select(ceremony_details.c.text).where(
            ceremony_details.c.ceremony_id == ceremony_id,
            ceremony_details.c.state == "suggestion",
        )
    )
    db.execute(
        suggestion_reports.insert().values(
            id=new_id(),
            wedding_id=me.wedding_id,
            reported_by=me.user_id,
            about="\n".join([ceremony["name"], *suggested])[:5000],
            created_at=now(),
            **new.model_dump(),
        )
    )
