"""Asking elders and advisers about ceremonies. Their answers never change the plan."""

from datetime import datetime, timedelta
from typing import Literal

import sqlalchemy as sa
from fastapi import APIRouter, Request
from pydantic import BaseModel, Field

from backend.access import Member, Membership, Planner, mine
from backend.activity import log_event, notify, planners, record, send
from backend.ceremonies import (
    Ceremony,
    Kind,
    State,
    add_detail,
    change_detail,
    confirmed_by,
    read,
)
from backend.db import Db, Row, many, new_id, now, one
from backend.errors import Problem, conflict, invalid, not_found
from backend.fields import Line, Words
from backend.limits import client_ip, limit
from backend.links import Secret, hashed, new_secret
from backend.tables import (
    ceremonies,
    ceremony_details,
    review_requests,
    reviews,
    wedding_name,
    weddings,
)

LINK_LASTS = timedelta(days=30)
MOST_ANSWERS = 200
Answer = Literal["confirm", "correct", "different", "unknown"]
router = APIRouter()


class NewReviewRequest(BaseModel):
    reviewer_name: Line
    language: Literal["en", "hi"] = "en"
    ceremony_ids: list[str] = Field(min_length=1, max_length=30)


class ReviewRequest(NewReviewRequest):
    id: str
    created_at: datetime
    expires_at: datetime
    revoked_at: datetime | None


class ReviewLink(ReviewRequest):
    token: str


class ReviewToken(BaseModel):
    token: Secret


class ReviewWords(BaseModel):
    """An answer about one ceremony. “I don't know” is a useful one."""

    answer: Answer
    how_done: Words = ""
    note: Words = ""
    may_name: bool = False


class LinkReview(ReviewWords):
    token: Secret
    ceremony_id: str


class RecordedReview(ReviewWords):
    reviewer_name: Line


class Review(ReviewWords):
    id: str
    ceremony_id: str
    reviewer_name: str
    recorded_by: str | None
    status: Literal["waiting", "accepted", "set_aside"]
    created_at: datetime


class Decision(BaseModel):
    """What to do with a review. Accepting it can write or replace a detail."""

    accept: bool
    kind: Kind = "other"
    detail_id: str | None = None
    text: Words = ""


class AskedDetail(BaseModel):
    kind: Kind
    state: State
    text: str
    question: str


class AskedCeremony(BaseModel):
    id: str
    name: str
    other_names: list[str]
    details: list[AskedDetail]
    answered: ReviewWords | None


class ReviewPage(BaseModel):
    wedding_name: str
    reviewer_name: str
    language: Literal["en", "hi"]
    ceremonies: list[AskedCeremony]


@router.post("/weddings/{wedding_id}/review-requests", status_code=201)
def create_review_request(new: NewReviewRequest, me: Planner, db: Db) -> ReviewLink:
    """Make a link for one reviewer. Its secret is shown only this once."""
    limit("review", me.user_id, 30, 3600)
    known = {each.id for each in read(db, me.wedding_id)}
    if not set(new.ceremony_ids) <= known:
        raise not_found("ceremony")
    token = new_secret()
    values = {
        "id": new_id(),
        "created_at": now(),
        "expires_at": now() + LINK_LASTS,
        "revoked_at": None,
        **new.model_dump(),
    }
    db.execute(
        review_requests.insert().values(
            wedding_id=me.wedding_id,
            token_hash=hashed(token),
            created_by=me.user_id,
            **values,
        )
    )
    record(db, me, "traditions", "asked someone to review ceremonies")
    return ReviewLink.model_validate({**values, "token": token})


@router.get("/weddings/{wedding_id}/review-requests")
def list_review_requests(me: Planner, db: Db) -> list[ReviewRequest]:
    """List the links made for reviewers, newest first."""
    rows = many(
        db,
        sa.select(review_requests)
        .where(review_requests.c.wedding_id == me.wedding_id)
        .order_by(review_requests.c.created_at.desc()),
    )
    return [ReviewRequest.model_validate(row) for row in rows]


@router.delete("/weddings/{wedding_id}/review-requests/{request_id}", status_code=204)
def revoke_review_request(request_id: str, me: Planner, db: Db) -> None:
    """Stop a reviewer's link from working. Their answers stay."""
    mine(db, me, review_requests, request_id, "link")
    db.execute(
        review_requests.update()
        .where(review_requests.c.id == request_id)
        .values(revoked_at=now())
    )
    record(db, me, "traditions", "turned off a reviewer's link")


@router.get("/weddings/{wedding_id}/reviews")
def list_reviews(me: Member, db: Db) -> list[Review]:
    """List what reviewers have said, side by side."""
    rows = many(
        db,
        sa.select(reviews)
        .where(reviews.c.wedding_id == me.wedding_id)
        .order_by(reviews.c.created_at.desc()),
    )
    return [Review.model_validate(row) for row in rows]


@router.post("/weddings/{wedding_id}/ceremonies/{ceremony_id}/reviews", status_code=201)
def record_review(ceremony_id: str, new: RecordedReview, me: Member, db: Db) -> Review:
    """Write down what someone told you, for example during a call."""
    ceremony = mine(db, me, ceremonies, ceremony_id, "ceremony")
    values = {
        "id": new_id(),
        "ceremony_id": ceremony_id,
        "recorded_by": me.user_id,
        "status": "waiting",
        "created_at": now(),
        **new.model_dump(),
    }
    db.execute(reviews.insert().values(wedding_id=me.wedding_id, **values))
    record(db, me, "traditions", f"wrote down a review of “{ceremony['name']}”")
    text = f"wrote down a review of “{ceremony['name']}”"
    notify(db, me, "traditions", planners(db, me.wedding_id), text)
    return Review.model_validate(values)


@router.post("/weddings/{wedding_id}/reviews/{review_id}/decision")
def decide_review(
    review_id: str, decision: Decision, me: Planner, db: Db
) -> list[Ceremony]:
    """Accept a review into the family's version, or set it aside."""
    row = mine(db, me, reviews, review_id, "review")
    if decision.accept and decision.text:
        _take(db, me, row, decision)
    db.execute(
        reviews.update()
        .where(reviews.c.id == review_id)
        .values(
            status="accepted" if decision.accept else "set_aside",
            decided_by=me.user_id,
        )
    )
    record(db, me, "traditions", "decided what to do with a review")
    return read(db, me.wedding_id, ceremonies.c.id == row["ceremony_id"])


def _take(db: sa.Connection, me: Membership, review: Row, decision: Decision) -> None:
    # A reviewer is named beside a custom only if they agreed to it.
    told_by = review["reviewer_name"] if review["may_name"] else ""
    values = {"text": decision.text, "told_by": told_by, **confirmed_by(me)}
    if not decision.detail_id:
        new = {"kind": decision.kind, **values}
        add_detail(db, me, review["ceremony_id"], new)
        return
    detail = mine(db, me, ceremony_details, decision.detail_id, "detail")
    if detail["ceremony_id"] != review["ceremony_id"]:
        raise not_found("detail")
    values |= {"links": [], "items": []}
    change_detail(db, me, detail, detail["version"], values)


def _open(db: sa.Connection, token: str, *, change: bool = False) -> Row:
    """Return the request that a link opens.

    A change waits for any other change to the same wedding.
    """
    query = (
        sa.select(review_requests, wedding_name.label("wedding_name"))
        .join(weddings, weddings.c.id == review_requests.c.wedding_id)
        .where(
            review_requests.c.token_hash == hashed(token),
            weddings.c.deleted_at.is_(None),
        )
    )
    row = one(db, query.with_for_update(of=weddings) if change else query)
    if not row:
        raise Problem(404, "bad_link", "This link isn't right.")
    if row["revoked_at"]:
        raise Problem(410, "link_revoked", "This link has been turned off.")
    if row["expires_at"] <= now():
        raise Problem(410, "link_expired", "This link has expired.")
    return row


@router.post("/reviews/open")
def open_review(link: ReviewToken, request: Request, db: Db) -> ReviewPage:
    """See the ceremonies you were asked about. This needs no account."""
    limit("review-page", client_ip(request), 60, 60)
    asked = _open(db, link.token)
    given = {
        row["ceremony_id"]: row
        for row in many(
            db,
            sa.select(reviews)
            .where(reviews.c.request_id == asked["id"])
            .order_by(reviews.c.created_at),
        )
    }
    found = read(db, asked["wedding_id"], ceremonies.c.id.in_(asked["ceremony_ids"]))
    return ReviewPage(
        wedding_name=asked["wedding_name"],
        reviewer_name=asked["reviewer_name"],
        language=asked["language"],
        ceremonies=[
            AskedCeremony.model_validate(
                {**each.model_dump(), "answered": given.get(each.id)}
            )
            for each in found
        ],
    )


@router.post("/reviews/answer", status_code=204)
def answer_review(new: LinkReview, request: Request, db: Db) -> None:
    """Answer about one ceremony. Answering again replaces what's still waiting."""
    limit("review-page", client_ip(request), 60, 60)
    asked = _open(db, new.token, change=True)
    if new.ceremony_id not in asked["ceremony_ids"]:
        raise not_found("ceremony")
    ceremony = one(db, sa.select(ceremonies).where(ceremonies.c.id == new.ceremony_id))
    if not ceremony:
        raise not_found("ceremony")
    if new.answer == "correct" and not (new.how_done or new.note):
        raise invalid("Tell us what is different.")
    earlier = (
        reviews.c.request_id == asked["id"],
        reviews.c.ceremony_id == new.ceremony_id,
    )
    if len(many(db, sa.select(reviews.c.id).where(*earlier))) >= MOST_ANSWERS:
        raise conflict("That's a lot of answers. Please call the family instead.")
    db.execute(reviews.delete().where(*earlier, reviews.c.status == "waiting"))
    db.execute(
        reviews.insert().values(
            id=new_id(),
            wedding_id=asked["wedding_id"],
            request_id=asked["id"],
            reviewer_name=asked["reviewer_name"],
            status="waiting",
            created_at=now(),
            **new.model_dump(exclude={"token"}),
        )
    )
    text = f"received a review of “{ceremony['name']}”"
    log_event(db, asked["wedding_id"], "traditions", text, None)
    send(db, asked["wedding_id"], "traditions", planners(db, asked["wedding_id"]), text)
