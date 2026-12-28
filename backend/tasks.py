"""Who is doing what before the wedding."""

from datetime import date
from typing import Literal

import sqlalchemy as sa
from fastapi import APIRouter
from pydantic import BaseModel, Field

from backend.access import Member, Membership, mine, save
from backend.activity import everyone, notify, record
from backend.db import Db, count, many, new_id, now
from backend.errors import conflict, invalid, not_allowed, not_found
from backend.fields import Line, Words
from backend.tables import ceremonies, task_owners, tasks

MOST = 500
Status = Literal["to_do", "in_progress", "blocked", "done", "cancelled"]
router = APIRouter()


class NewTask(BaseModel):
    title: Line
    details: Words = ""
    ceremony_id: str | None = None
    due_date: date | None = None
    status: Status = "to_do"
    owners: list[str] = Field(default=[], max_length=20)


class TaskChange(NewTask):
    version: int


class Task(NewTask):
    id: str
    created_by: str
    version: int


def _read(
    db: sa.Connection, wedding_id: str, *where: sa.ColumnElement[bool]
) -> list[Task]:
    rows = many(
        db,
        sa.select(tasks)
        .where(tasks.c.wedding_id == wedding_id, *where)
        .order_by(tasks.c.due_date.is_(None), tasks.c.due_date, tasks.c.created_at),
    )
    owners: dict[str, list[str]] = {row["id"]: [] for row in rows}
    for owner in many(
        db, sa.select(task_owners).where(task_owners.c.task_id.in_(list(owners)))
    ):
        owners[owner["task_id"]].append(owner["user_id"])
    return [Task.model_validate({**row, "owners": owners[row["id"]]}) for row in rows]


def _one(db: sa.Connection, me: Membership, task_id: str) -> Task:
    found = _read(db, me.wedding_id, tasks.c.id == task_id)
    if not found:
        raise not_found("task")
    return found[0]


def _set_owners(db: sa.Connection, task_id: str, owners: list[str]) -> None:
    db.execute(task_owners.delete().where(task_owners.c.task_id == task_id))
    for user_id in sorted(set(owners)):
        db.execute(task_owners.insert().values(task_id=task_id, user_id=user_id))


def _check(
    db: sa.Connection, me: Membership, new: NewTask, before: set[str] | None = None
) -> None:
    if new.ceremony_id:
        mine(db, me, ceremonies, new.ceremony_id, "ceremony")
    if set(new.owners) - everyone(db, me.wedding_id) - (before or set()):
        raise invalid("Choose people who are in this wedding.")


@router.get("/weddings/{wedding_id}/tasks")
def list_tasks(me: Member, db: Db) -> list[Task]:
    """List the tasks, with the soonest first."""
    return _read(db, me.wedding_id)


@router.post("/weddings/{wedding_id}/tasks", status_code=201)
def create_task(new: NewTask, me: Member, db: Db) -> Task:
    """Add a task."""
    _check(db, me, new)
    if count(db, tasks, tasks.c.wedding_id == me.wedding_id) >= MOST:
        raise conflict("That's as many tasks as one wedding can hold.")
    task_id = new_id()
    db.execute(
        tasks.insert().values(
            id=task_id,
            wedding_id=me.wedding_id,
            created_by=me.user_id,
            created_at=now(),
            **new.model_dump(exclude={"owners"}),
        )
    )
    _set_owners(db, task_id, new.owners)
    record(db, me, "tasks", f"added the task “{new.title}”")
    notify(db, me, "tasks", new.owners, f"gave you a task: {new.title}")
    return _one(db, me, task_id)


@router.put("/weddings/{wedding_id}/tasks/{task_id}")
def update_task(task_id: str, change: TaskChange, me: Member, db: Db) -> Task:
    """Change a task."""
    before = _one(db, me, task_id)
    _check(db, me, change, set(before.owners))
    row = mine(db, me, tasks, task_id, "task")
    values = change.model_dump(exclude={"owners", "version"})
    save(db, tasks, row, change.version, values, newer=before)
    _set_owners(db, task_id, change.owners)
    if change.status != before.status:
        state = change.status.replace("_", " ")
        record(db, me, "tasks", f"marked “{change.title}” as {state}")
    else:
        record(db, me, "tasks", f"updated the task “{change.title}”")
    added = set(change.owners) - set(before.owners)
    notify(db, me, "tasks", added, f"gave you a task: {change.title}")
    return _one(db, me, task_id)


@router.delete("/weddings/{wedding_id}/tasks/{task_id}", status_code=204)
def delete_task(task_id: str, me: Member, db: Db) -> None:
    """Delete a task. A contributor can delete only their own."""
    task = _one(db, me, task_id)
    if not me.plans and task.created_by != me.user_id:
        raise not_allowed("Only a coordinator or whoever added it can delete a task.")
    db.execute(task_owners.delete().where(task_owners.c.task_id == task_id))
    db.execute(tasks.delete().where(tasks.c.id == task_id))
    record(db, me, "tasks", f"deleted the task “{task.title}”")
