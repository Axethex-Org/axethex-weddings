"""A database, stand-in services and people to test with.

The tests use SQLite unless TEST_DATABASE_URL names a PostgreSQL database.
"""

import os
import tempfile
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, cast
from uuid import uuid4

FOLDER = Path(tempfile.mkdtemp(prefix="weddings-tests-"))
for name in list(os.environ):
    if name.startswith(
        (
            "SUPABASE_",
            "OPENROUTER_",
            "SENTRY_",
            "AI_",
            "LINK_",
            "SMTP_",
            "APP_",
            "WEDDING_",
            "CRON_",
            "VERCEL",
            "SERVERLESS",
        )
    ):
        del os.environ[name]
os.environ |= {
    "ENV_FILE": "",
    "ENVIRONMENT": "local",
    "DATABASE_URL": os.getenv("TEST_DATABASE_URL") or f"sqlite:///{FOLDER / 'test.db'}",
    "STANDINS_DIR": str(FOLDER),
    "STANDINS_URL": "http://standins.test",
}

import pytest  # noqa: E402
from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from agent.main import openrouter_model  # noqa: E402
from backend import (  # noqa: E402
    accounts,
    ai_assistant,
    auth,
    limits,
    mail,
)
from backend.main import app  # noqa: E402
from standins import main as standins  # noqa: E402

API = "/api/v1"
SECRET = {"Authorization": f"Bearer {standins.SECRET_KEY}"}


@pytest.fixture(scope="session", autouse=True)
def database() -> None:
    """Build the tables with the migrations, as a deployment does."""
    command.upgrade(Config("alembic.ini"), "head")


@pytest.fixture(autouse=True)
def services(monkeypatch: pytest.MonkeyPatch) -> None:
    """Connect the backend to the stand-ins, without a network."""
    url = "http://standins.test"
    limits.reset()
    standins.mode["openrouter"] = "ok"
    monkeypatch.setattr(
        ai_assistant,
        "search_client",
        lambda: TestClient(standins.app, f"{url}/openrouter"),
    )
    monkeypatch.setattr(
        auth, "signing_key", lambda token: standins.store.key.public_key()
    )
    monkeypatch.setattr(
        accounts,
        "_client",
        lambda: TestClient(standins.app, f"{url}/auth/v1/admin/users", headers=SECRET),
    )
    standins.store.outbox.clear()
    monkeypatch.setattr(
        mail,
        "_leave_in_outbox",
        lambda email: standins.store.outbox.append(
            {"to": email.to, "kind": email.subject, "url": email.url}
        ),
    )
    monkeypatch.setattr(
        ai_assistant,
        "chat_model",
        lambda: openrouter_model(
            "test/model",
            f"{url}/openrouter",
            "local",
            http_client=cast(Any, TestClient(standins.app, url)),
        ),
    )


@dataclass
class Someone:
    """A signed-in person, with shortcuts for the requests they make."""

    name: str
    id: str = field(default_factory=lambda: str(uuid4()))
    session: str = field(default_factory=lambda: str(uuid4()))

    def __post_init__(self) -> None:
        """Sign them in."""
        user = {
            "id": self.id,
            "email": f"{self.id}@example.com",
            "user_metadata": {"display_name": self.name},
        }
        standins.store.users[self.id] = user
        token = standins.access_token(user, self.session)
        self.client = TestClient(app, headers={"Authorization": f"Bearer {token}"})

    def ask(
        self,
        method: str,
        path: str,
        body: Any = None,
        status: int = 200,
        **headers: str,
    ) -> Any:
        """Send a request, check its status and return the reply."""
        sent = {name.replace("_", "-"): value for name, value in headers.items()}
        reply = self.client.request(method, API + path, json=body, headers=sent)
        assert reply.status_code == status, reply.text
        return reply.json() if reply.content else None

    def refused(self, method: str, path: str, status: int, body: Any = None) -> str:
        """Send a request that should be refused, and return the reason."""
        return self.ask(method, path, body, status)["error"]["message"]


@dataclass
class Family:
    """A wedding with an organiser, a coordinator, a contributor and an outsider."""

    wedding: str
    asha: Someone
    ben: Someone
    chen: Someone
    outsider: Someone

    @property
    def path(self) -> str:
        """The start of every address about this wedding."""
        return f"/weddings/{self.wedding}"

    def join(self, person: Someone, role: str) -> Someone:
        """Bring someone into the wedding through a link."""
        path = f"{self.path}/member-invitations"
        link = self.asha.ask("POST", path, {"role": role}, 201)
        person.ask("POST", "/member-invitations/accept", {"token": link["token"]})
        return person

    def ceremony(self, name: str = "Example ceremony A") -> dict[str, Any]:
        """Add a ceremony by hand."""
        return self.asha.ask("POST", f"{self.path}/ceremonies", {"name": name}, 201)

    def event(self, title: str = "Example event", **details: Any) -> str:
        """Add a confirmed event, and return its id."""
        body = {
            "title": title,
            "date": "2027-11-20",
            "start_time": "10:00",
            "time_zone": "Asia/Kolkata",
            "status": "confirmed",
            **details,
        }
        calendar = self.asha.ask("POST", f"{self.path}/events", body, 201)
        return next(each["id"] for each in calendar["events"] if each["title"] == title)

    def household(self, name: str, events: list[str], **details: Any) -> str:
        """Add a household, and return its id."""
        body = {"name": name, "adults": 2, "event_ids": events, **details}
        guests = self.asha.ask("POST", f"{self.path}/guests", body, 201)
        return next(each["id"] for each in guests["households"] if each["name"] == name)

    def write_invitation(self, **details: Any) -> dict[str, Any]:
        """Write an invitation that's ready to approve."""
        now = self.asha.ask("GET", f"{self.path}/invitation")
        body = {
            "heading_en": "Come and celebrate",
            "message_en": "We would love to see you.",
            "version": now["version"],
            **details,
        }
        return self.asha.ask("PUT", f"{self.path}/invitation", body)

    def approve(self) -> None:
        """Approve the invitation as it is now."""
        now = self.asha.ask("GET", f"{self.path}/invitation")
        body = {"fingerprint": now["fingerprint"]}
        self.asha.ask("POST", f"{self.path}/invitation/approve", body)

    def guest_token(self, household: str, again: bool = False) -> str:
        """Return the secret in a household's link."""
        path = f"{self.path}/guests/{household}/link"
        return self.asha.ask("POST", path, {"again": again})["url"].split("#")[1]


@pytest.fixture
def someone() -> Callable[[str], Someone]:
    """Return a way to sign in a new person."""
    return Someone


WEDDING = {"partner_one": "Mira", "partner_two": "Sam", "adults_agree": True}


@pytest.fixture
def family() -> Family:
    """Return a wedding with people in it."""
    asha = Someone("Asha")
    wedding = asha.ask("POST", "/weddings", WEDDING, 201)["id"]
    made = Family(wedding, asha, Someone("Ben"), Someone("Chen"), Someone("Olive"))
    made.join(made.ben, "coordinator")
    made.join(made.chen, "contributor")
    return made
