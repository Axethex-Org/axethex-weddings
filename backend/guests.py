"""The guest list. Only the organiser and coordinators can see it."""

import csv
import io
import re
from datetime import datetime
from typing import Annotated, Any, Literal

import sqlalchemy as sa
from fastapi import APIRouter
from pydantic import AfterValidator, BaseModel, Field

from backend import sharing
from backend.access import Member, Membership, Organiser, Planner, mine
from backend.activity import record, touch
from backend.db import Db, Row, count, many, new_id, now, one
from backend.errors import conflict, invalid, not_found
from backend.fields import Line, ShortWords
from backend.limits import limit
from backend.links import guest_secret, hashed, new_secret
from backend.rsvps import Reply, replies
from backend.tables import (
    events,
    export_log,
    group_events,
    guest_groups,
    household_events,
    households,
    rsvp_answers,
    rsvps,
    shares,
)
from backend.weddings import forbid_erased

MOST_HOUSEHOLDS = 2000
MOST_GROUPS = 50
COLUMNS = ("name", "adults", "children", "group", "language", "phone")
LANGUAGES = {"en": "en", "english": "en", "hi": "hi", "hindi": "hi", "हिन्दी": "hi"}
LANGUAGES |= {"हिंदी": "hi", "": "en"}
SHORTEST, LONGEST = 8, 15
router = APIRouter()


def tidy_phone(given: str, country_code: str = "") -> str:
    """Return a number as WhatsApp needs it: digits only, country code first."""
    digits = re.sub(r"['\s().\-‐-―]", "", given)
    if not digits:
        return ""
    if digits.startswith("+"):
        digits = digits[1:]
    elif digits.startswith("00"):
        digits = digits[2:]
    elif country_code:
        digits = country_code + digits.lstrip("0")
    else:
        raise ValueError("Start the number with + and the country code.")
    if not digits.isascii() or not digits.isdecimal():
        raise ValueError("That phone number has something else in it.")
    if digits.startswith("0") or not SHORTEST <= len(digits) <= LONGEST:
        raise ValueError("That phone number doesn't look right.")
    return digits


def _phone(given: str) -> str:
    # Numbers we have already tidied come back as digits with a plus.
    return tidy_phone(given)


Phone = Annotated[str, AfterValidator(_phone), Field(max_length=40)]


class HouseholdDetails(BaseModel):
    """Children are only a number. The product never asks for their names."""

    name: Line
    adults: int = Field(default=1, ge=0, le=100)
    children: int = Field(default=0, ge=0, le=100)
    group_id: str | None = None
    language: Literal["en", "hi"] = "en"
    phone: Phone = ""
    no_more_messages: bool = False
    # Leave empty to follow the group.
    event_ids: list[str] | None = Field(default=None, max_length=100)


class Household(BaseModel):
    id: str
    name: str
    adults: int
    children: int
    group_id: str | None
    language: Literal["en", "hi"]
    phone: str
    no_more_messages: bool
    own_events: bool
    event_ids: list[str]
    status: Literal["not_shared", "shared", "replied"]
    shared_at: datetime | None
    out_of_date: bool
    link_on: bool
    reply: Reply | None


class GroupDetails(BaseModel):
    name: Line
    event_ids: list[str] = Field(default=[], max_length=100)


class GuestGroup(GroupDetails):
    id: str


class GuestList(BaseModel):
    groups: list[GuestGroup]
    households: list[Household]


class GuestFile(BaseModel):
    text: str = Field(max_length=900_000)
    country_code: str = Field(default="", pattern=r"^\d{0,4}$")


class GuestImport(GuestFile):
    include_duplicates: bool = False


class FileRow(BaseModel):
    line: int
    name: str
    adults: int
    children: int
    group: str
    language: Literal["en", "hi"]
    phone: str
    problems: list[str]
    duplicate: bool


class FilePreview(BaseModel):
    rows: list[FileRow]
    ready: int
    duplicates: int
    with_problems: int


class Imported(BaseModel):
    added: int
    guests: GuestList


class GuestCounts(BaseModel):
    """All that a contributor may know about the guests."""

    households: int
    adults: int
    children: int


def _status(shared: bool, replied: bool) -> str:
    if replied:
        return "replied"
    return "shared" if shared else "not_shared"


def read_guests(db: sa.Connection, wedding_id: str) -> GuestList:
    """Return the groups and households of a wedding."""
    invited = sharing.invited_to(db, wedding_id)
    last = sharing.last_shares(db, wedding_id)
    changed = sharing.out_of_date(db, wedding_id)
    given = replies(db, wedding_id)
    found = []
    for row in sharing.household_rows(db, wedding_id):
        share, reply = last.get(row["id"]), given.get(row["id"])
        found.append(
            Household.model_validate(
                {
                    **row,
                    "phone": f"+{row['phone']}" if row["phone"] else "",
                    "event_ids": invited[row["id"]],
                    "status": _status(bool(share), bool(reply)),
                    "shared_at": share["shared_at"] if share else None,
                    "out_of_date": row["id"] in changed,
                    "link_on": row["link_revoked_at"] is None,
                    "reply": reply,
                }
            )
        )
    chosen: dict[str, list[str]] = {}
    here = guest_groups.c.wedding_id == wedding_id
    for link in many(db, sa.select(group_events).join(guest_groups).where(here)):
        chosen.setdefault(link["group_id"], []).append(link["event_id"])
    groups = [
        GuestGroup.model_validate({**row, "event_ids": chosen.get(row["id"], [])})
        for row in many(
            db, sa.select(guest_groups).where(here).order_by(guest_groups.c.name)
        )
    ]
    return GuestList(groups=groups, households=found)


@router.get("/weddings/{wedding_id}/guests")
def list_guests(me: Planner, db: Db) -> GuestList:
    """List the groups and households, with their replies."""
    return read_guests(db, me.wedding_id)


@router.get("/weddings/{wedding_id}/guests/count")
def count_guests(me: Member, db: Db) -> GuestCounts:
    """Get only how many guests there are."""
    row = one(
        db,
        sa.select(
            sa.func.count().label("households"),
            sa.func.coalesce(sa.func.sum(households.c.adults), 0).label("adults"),
            sa.func.coalesce(sa.func.sum(households.c.children), 0).label("children"),
        ).where(households.c.wedding_id == me.wedding_id),
    )
    return GuestCounts.model_validate(row)


def _check_events(db: sa.Connection, me: Membership, event_ids: list[str]) -> None:
    known = set(
        db.scalars(sa.select(events.c.id).where(events.c.wedding_id == me.wedding_id))
    )
    if not set(event_ids) <= known:
        raise not_found("event")


def _set_group_events(db: sa.Connection, group_id: str, event_ids: list[str]) -> None:
    db.execute(group_events.delete().where(group_events.c.group_id == group_id))
    for event_id in sorted(set(event_ids)):
        db.execute(group_events.insert().values(group_id=group_id, event_id=event_id))


def _same_name(db: sa.Connection, me: Membership, name: str) -> Row | None:
    return one(
        db,
        sa.select(guest_groups).where(
            guest_groups.c.wedding_id == me.wedding_id,
            sa.func.lower(guest_groups.c.name) == name.lower(),
        ),
    )


def _add_group(db: sa.Connection, me: Membership, name: str) -> str:
    here = guest_groups.c.wedding_id == me.wedding_id
    if count(db, guest_groups, here) >= MOST_GROUPS:
        raise conflict("That's as many groups as one wedding can hold.")
    group_id = new_id()
    db.execute(
        guest_groups.insert().values(id=group_id, wedding_id=me.wedding_id, name=name)
    )
    return group_id


@router.post("/weddings/{wedding_id}/guest-groups", status_code=201)
def create_guest_group(new: GroupDetails, me: Planner, db: Db) -> GuestList:
    """Add a group, and choose the events it's invited to."""
    _check_events(db, me, new.event_ids)
    if _same_name(db, me, new.name):
        raise conflict("There's already a group with that name.")
    _set_group_events(db, _add_group(db, me, new.name), new.event_ids)
    record(db, me, "guests", "added a guest group")
    return read_guests(db, me.wedding_id)


@router.put("/weddings/{wedding_id}/guest-groups/{group_id}")
def update_guest_group(
    group_id: str, change: GroupDetails, me: Planner, db: Db
) -> GuestList:
    """Rename a group, or change its events."""
    mine(db, me, guest_groups, group_id, "group")
    _check_events(db, me, change.event_ids)
    same = _same_name(db, me, change.name)
    if same and same["id"] != group_id:
        raise conflict("There's already a group with that name.")
    db.execute(
        guest_groups.update()
        .where(guest_groups.c.id == group_id)
        .values(name=change.name)
    )
    _set_group_events(db, group_id, change.event_ids)
    record(db, me, "guests", "changed a guest group")
    return read_guests(db, me.wedding_id)


@router.delete("/weddings/{wedding_id}/guest-groups/{group_id}")
def delete_guest_group(group_id: str, me: Planner, db: Db) -> GuestList:
    """Delete a group. Its households stay, with no group."""
    mine(db, me, guest_groups, group_id, "group")
    db.execute(
        households.update()
        .where(households.c.group_id == group_id)
        .values(group_id=None)
    )
    _set_group_events(db, group_id, [])
    db.execute(guest_groups.delete().where(guest_groups.c.id == group_id))
    record(db, me, "guests", "deleted a guest group")
    return read_guests(db, me.wedding_id)


def new_link(household_id: str) -> dict[str, Any]:
    """Return the values that give a household a new link. Any older one stops."""
    salt = new_secret()
    return {
        "link_salt": salt,
        "link_hash": hashed(guest_secret(household_id, salt)),
        "link_made_at": now(),
        "link_revoked_at": None,
    }


def _add_household(db: sa.Connection, me: Membership, values: dict[str, Any]) -> str:
    household_id = new_id()
    db.execute(
        households.insert().values(
            id=household_id,
            wedding_id=me.wedding_id,
            created_at=now(),
            **new_link(household_id),
            **values,
        )
    )
    return household_id


def _set_own_events(
    db: sa.Connection, household_id: str, event_ids: list[str] | None
) -> None:
    db.execute(
        household_events.delete().where(household_events.c.household_id == household_id)
    )
    for event_id in sorted(set(event_ids or [])):
        db.execute(
            household_events.insert().values(
                household_id=household_id, event_id=event_id
            )
        )


def _values(db: sa.Connection, me: Membership, new: HouseholdDetails) -> dict[str, Any]:
    if new.adults + new.children < 1:
        raise invalid("A household needs at least one person.")
    if new.group_id:
        mine(db, me, guest_groups, new.group_id, "group")
    _check_events(db, me, new.event_ids or [])
    values = new.model_dump(exclude={"event_ids"})
    return {**values, "own_events": new.event_ids is not None}


def _check_room(db: sa.Connection, me: Membership, more: int = 1) -> None:
    forbid_erased(me)
    here = households.c.wedding_id == me.wedding_id
    if count(db, households, here) + more > MOST_HOUSEHOLDS:
        raise conflict(f"A guest list can hold {MOST_HOUSEHOLDS} households.")


@router.post("/weddings/{wedding_id}/guests", status_code=201)
def create_household(new: HouseholdDetails, me: Planner, db: Db) -> GuestList:
    """Add a household."""
    _check_room(db, me)
    household_id = _add_household(db, me, _values(db, me, new))
    _set_own_events(db, household_id, new.event_ids)
    record(db, me, "guests", "added a household")
    return read_guests(db, me.wedding_id)


@router.put("/weddings/{wedding_id}/guests/{household_id}")
def update_household(
    household_id: str, change: HouseholdDetails, me: Planner, db: Db
) -> GuestList:
    """Change a household."""
    mine(db, me, households, household_id, "household")
    db.execute(
        households.update()
        .where(households.c.id == household_id)
        .values(**_values(db, me, change))
    )
    _set_own_events(db, household_id, change.event_ids)
    record(db, me, "guests", "changed a household")
    return read_guests(db, me.wedding_id)


def erase_households(db: sa.Connection, ids: list[str]) -> None:
    """Delete households, with everything kept about them."""
    for table in (rsvp_answers, rsvps, shares, household_events):
        db.execute(table.delete().where(table.c.household_id.in_(ids)))
    db.execute(households.delete().where(households.c.id.in_(ids)))


@router.delete("/weddings/{wedding_id}/guests/{household_id}")
def delete_household(household_id: str, me: Planner, db: Db) -> GuestList:
    """Delete a household, with its reply. Its link stops working."""
    mine(db, me, households, household_id, "household")
    erase_households(db, [household_id])
    record(db, me, "guests", "deleted a household")
    return read_guests(db, me.wedding_id)


@router.delete("/weddings/{wedding_id}/guests", status_code=204)
def delete_guest_list(me: Organiser, db: Db) -> None:
    """Delete every household, with their replies."""
    here = households.c.wedding_id == me.wedding_id
    erase_households(db, [*db.scalars(sa.select(households.c.id).where(here))])
    record(db, me, "guests", "deleted the guest list")


def _number(given: str, default: int, problems: list[str], what: str) -> int:
    if not given:
        return default
    if given.isascii() and given.isdecimal() and int(given) <= 100:  # noqa: PLR2004
        return int(given)
    problems.append(f"“{what}” needs to be a number up to 100.")
    return default


def _file_row(line: int, cells: dict[str, str], country_code: str) -> FileRow:
    problems: list[str] = []
    name = cells["name"]
    if not name:
        problems.append("There's no name.")
    if len(name) > 120:  # noqa: PLR2004
        problems.append("The name is too long.")
    adults = _number(cells["adults"], 1, problems, "adults")
    children = _number(cells["children"], 0, problems, "children")
    if not problems and adults + children < 1:
        problems.append("There's nobody in this household.")
    language = LANGUAGES.get(cells["language"].lower())
    if not language:
        problems.append("The language needs to be English or Hindi.")
    phone = ""
    try:
        phone = tidy_phone(cells["phone"], country_code)
    except ValueError as error:
        problems.append(str(error))
    return FileRow.model_validate(
        {
            "line": line,
            "name": name[:120],
            "adults": adults,
            "children": children,
            "group": cells["group"][:120],
            "language": language or "en",
            "phone": phone,
            "problems": problems,
            "duplicate": False,
        }
    )


def _read_file(db: sa.Connection, me: Membership, file: GuestFile) -> list[FileRow]:
    """Read a CSV file. The first line names the columns, and only `name` is needed."""
    text = file.text.removeprefix("\ufeff")
    first = text.split("\n", 1)[0]
    separator = max(",;\t", key=first.count)
    try:
        lines = csv.reader(io.StringIO(text), delimiter=separator)
        header = [cell.strip().lower() for cell in next(lines, [])]
        if "name" not in header:
            raise invalid("The first line needs to name the columns, such as “name”.")
        rows = []
        for cells in lines:
            if not any(cell.strip() for cell in cells):
                continue
            given = {
                key: " ".join(value.split())
                for key, value in zip(header, cells, strict=False)
            }
            wanted = {key: given.get(key, "") for key in COLUMNS}
            rows.append(_file_row(lines.line_num, wanted, file.country_code))
    except csv.Error as error:
        raise invalid("We couldn't read that file. Save it as CSV.") from error
    if len(rows) > MOST_HOUSEHOLDS:
        raise invalid(f"A guest list can hold {MOST_HOUSEHOLDS} households.")
    kept = sharing.household_rows(db, me.wedding_id)
    names = {row["name"].casefold() for row in kept}
    phones = {row["phone"] for row in kept if row["phone"]}
    for row in rows:
        row.duplicate = row.name.casefold() in names or row.phone in phones
        names.add(row.name.casefold())
        phones |= {row.phone} - {""}
    return rows


@router.post("/weddings/{wedding_id}/guests/import/preview")
def preview_guest_import(file: GuestFile, me: Planner, db: Db) -> FilePreview:
    """Read a file and say what would happen. This changes nothing."""
    rows = _read_file(db, me, file)
    return FilePreview(
        rows=rows,
        ready=sum(not row.problems and not row.duplicate for row in rows),
        duplicates=sum(not row.problems and row.duplicate for row in rows),
        with_problems=sum(bool(row.problems) for row in rows),
    )


@router.post("/weddings/{wedding_id}/guests/import", status_code=201)
def import_guests(file: GuestImport, me: Planner, db: Db) -> Imported:
    """Add the households in a file. Rows with problems are left out."""
    chosen = [
        row
        for row in _read_file(db, me, file)
        if not row.problems and (file.include_duplicates or not row.duplicate)
    ]
    _check_room(db, me, len(chosen))
    groups: dict[str, str] = {}
    for row in chosen:
        key = row.group.lower()
        if key and key not in groups:
            same = _same_name(db, me, row.group)
            groups[key] = same["id"] if same else _add_group(db, me, row.group)
        values = row.model_dump(include={"name", "adults", "children", "phone"})
        values |= {"language": row.language, "group_id": groups.get(key)}
        _add_household(db, me, values)
    record(db, me, "guests", f"imported {len(chosen)} households")
    return Imported(added=len(chosen), guests=read_guests(db, me.wedding_id))


class ExportFile(BaseModel):
    name: ShortWords
    text: str


def _safe(value: object) -> str:
    """Stop a spreadsheet from running a cell as a formula."""
    text = str(value)
    return f"'{text}" if text[:1] in tuple("=+-@\t\r") else text


@router.post("/weddings/{wedding_id}/guests/export")
def export_guests(me: Planner, db: Db) -> ExportFile:
    """Get the guest list and replies as CSV. Each export is logged."""
    limit("export", me.user_id, 20, 3600)
    guests = read_guests(db, me.wedding_id)
    groups = {group.id: group.name for group in guests.groups}
    titles = {row["id"]: row["title"] for row in sharing.event_rows(db, me.wedding_id)}
    file = io.StringIO()
    writer = csv.writer(file)
    extra = ("status", "dietary", "access needs", "note")
    writer.writerow([_safe(cell) for cell in (*COLUMNS, *extra, *titles.values())])
    for each in guests.households:
        answers = {
            answer.event_id: f"{answer.answer} ({answer.attending})"
            for answer in (each.reply.answers if each.reply else [])
        }
        words = (
            (each.reply.dietary, each.reply.access_needs, each.reply.note)
            if each.reply
            else ("", "", "")
        )
        cells = (
            each.name,
            each.adults,
            each.children,
            groups.get(each.group_id or "", ""),
            each.language,
            each.phone,
            each.status.replace("_", " "),
            *words,
            *(answers.get(event_id, "") for event_id in titles),
        )
        writer.writerow([_safe(cell) for cell in cells])
    db.execute(
        export_log.insert().values(
            wedding_id=me.wedding_id,
            exported_by=me.user_id,
            households=len(guests.households),
            exported_at=now(),
        )
    )
    record(db, me, "guests", "exported the guest list")
    touch(db, me.wedding_id)
    return ExportFile(name="guests.csv", text=file.getvalue())
