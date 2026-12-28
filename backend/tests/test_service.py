"""What protects the service itself, rather than one wedding."""

import dataclasses
from datetime import timedelta
from pathlib import Path
from typing import Any

import pytest
import sentry_sdk
import sqlalchemy as sa
from fastapi.testclient import TestClient
from sentry_sdk.envelope import Envelope
from sentry_sdk.transport import Transport

from backend import config, error_tracking, guard, jobs, main, members
from backend.config import settings
from backend.db import engine, now
from backend.main import app
from backend.tables import review_requests
from backend.tests.conftest import API, Family


def test_search_engines_leave_out_pages_with_a_secret(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    (tmp_path / "index.html").write_text("<title>Weddings</title>")
    monkeypatch.setattr(main, "PAGES", tmp_path)
    client = TestClient(app)
    for page in ("i", "review", "join", "confirm", "unsubscribe"):
        assert "noindex" in client.get(f"/{page}").headers["x-robots-tag"], page
    assert "x-robots-tag" not in client.get("/about").headers


def test_a_request_that_is_too_large_is_refused() -> None:
    client = TestClient(app)
    large = b"x" * (guard.LARGEST + 1)
    assert client.post(f"{API}/rsvp/open", content=large).status_code == 413
    pieces = (large[start : start + 65_536] for start in range(0, len(large), 65_536))
    assert client.post(f"{API}/rsvp/open", content=pieces).status_code == 413


def test_a_hosted_site_limits_requests_from_one_address(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    hosted = dataclasses.replace(settings, environment="production")
    monkeypatch.setattr(guard, "settings", hosted)
    monkeypatch.setattr(guard, "MOST_A_MINUTE", 2)
    client = TestClient(app)
    given = [client.get(f"{API}/health").status_code for _ in range(3)]
    assert given == [200, 200, 429]


@pytest.mark.parametrize("path", ["/rsvp/open", "/reviews/open"])
def test_guessing_links_is_slowed_down(path: str) -> None:
    client = TestClient(app)
    given = [
        client.post(API + path, json={"token": f"{guess:030}"}).status_code
        for guess in range(61)
    ]
    assert set(given[:60]) == {404}
    assert given[60] == 429


def test_only_the_scheduler_starts_regular_jobs(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    client = TestClient(app)
    path, right = f"{API}/jobs/erase", {"Authorization": "Bearer right"}
    assert client.post(path, headers={"Authorization": "Bearer "}).status_code == 404
    known = dataclasses.replace(settings, cron_secret="right")
    monkeypatch.setattr(jobs, "settings", known)
    assert client.post(path).status_code == 404
    assert client.post(path, headers={"Authorization": "Bearer no"}).status_code == 404
    assert client.post(path, headers=right).status_code == 200


def test_invitations_by_email_run_out(
    family: Family, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(members, "EMAILS_A_DAY", 1)
    path = f"{family.path}/member-invitations/email"
    family.asha.ask("POST", path, {"email": "one@example.com"}, 201)
    family.asha.refused("POST", path, 429, {"email": "two@example.com"})


def test_an_elders_link_runs_out(family: Family) -> None:
    body = {"reviewer_name": "Nani", "ceremony_ids": [family.ceremony()["id"]]}
    path = f"{family.path}/review-requests"
    link = family.asha.ask("POST", path, body, 201)
    with engine.begin() as db:
        db.execute(
            review_requests.update()
            .where(review_requests.c.id == link["id"])
            .values(expires_at=now() - timedelta(days=1))
        )
    reply = TestClient(app).post(f"{API}/reviews/open", json={"token": link["token"]})
    assert reply.status_code == 410


def test_a_hosted_site_refuses_settings_that_are_missing_or_weak(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.setenv("VERCEL", "1")
    with pytest.raises(RuntimeError, match="CRON_SECRET"):
        config.load()
    for name in config.NEEDED_SERVERLESS:
        monkeypatch.setenv(name, "x" * 32)
    monkeypatch.setenv("LINK_SECRET", "guessable")
    with pytest.raises(RuntimeError, match="at least 32") as refused:
        config.load()
    assert "guessable" not in str(refused.value)
    monkeypatch.setenv("LINK_SECRET", "x" * 32)
    assert config.load().hosted


class Kept(Transport):
    """Keeps what would have been sent to Sentry."""

    def __init__(self) -> None:
        super().__init__()
        self.sent: list[Any] = []

    def capture_envelope(self, envelope: Envelope) -> None:
        self.sent += [item.payload.json for item in envelope.items]


def test_error_reports_leave_out_what_people_wrote() -> None:
    kept = Kept()
    error_tracking.start("https://key@errors.example.com/1", "test", kept)
    try:
        guest = "The Example family"
        try:
            raise ValueError(guest)
        except ValueError as error:
            sentry_sdk.capture_exception(error)
        sentry_sdk.flush()
    finally:
        sentry_sdk.init()
    assert "ValueError" in str(kept.sent)
    assert "The Example family" not in str(kept.sent)


@pytest.mark.skipif(engine.dialect.name == "sqlite", reason="needs PostgreSQL")
def test_every_table_is_locked_against_supabases_own_api() -> None:
    unlocked = """
        select relname from pg_class where relkind = 'r' and not relrowsecurity
        and relnamespace = current_schema()::regnamespace
    """
    with engine.begin() as db:
        assert db.scalars(sa.text(unlocked)).all() == []
