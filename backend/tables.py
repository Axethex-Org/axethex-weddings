"""The database tables."""

from datetime import UTC, datetime
from typing import Any

import sqlalchemy as sa

metadata = sa.MetaData(
    naming_convention={
        "ix": "ix_%(table_name)s_%(column_0_N_name)s",
        "uq": "uq_%(table_name)s_%(column_0_N_name)s",
        "fk": "fk_%(table_name)s_%(column_0_name)s",
        "pk": "pk_%(table_name)s",
    }
)


class Moment(sa.TypeDecorator[datetime]):
    """A time that is always UTC, on SQLite and PostgreSQL alike."""

    impl = sa.DateTime
    cache_ok = True

    def process_bind_param(self, value: datetime | None, dialect: Any) -> Any:
        """Store the time in UTC without its zone."""
        return value.astimezone(UTC).replace(tzinfo=None) if value else None

    def process_result_value(self, value: Any, dialect: Any) -> datetime | None:
        """Give the time its zone back."""
        return value.replace(tzinfo=UTC) if value else None


def _id() -> sa.Column[str]:
    return sa.Column("id", sa.String(36), primary_key=True)


def _user(name: str, nullable: bool = False) -> sa.Column[str]:
    return sa.Column(
        name, sa.String(36), sa.ForeignKey("profiles.user_id"), nullable=nullable
    )


def _to(name: str, target: str, nullable: bool = False) -> sa.Column[str]:
    return sa.Column(
        name, sa.String(36), sa.ForeignKey(target), nullable=nullable, index=True
    )


def _wedding() -> sa.Column[str]:
    return _to("wedding_id", "weddings.id")


def _text(name: str, default: str = "") -> sa.Column[str]:
    return sa.Column(name, sa.Text, nullable=False, default=default)


def _when(name: str, nullable: bool = False) -> sa.Column[datetime]:
    return sa.Column(name, Moment, nullable=nullable)


def _flag(name: str, default: bool = False) -> sa.Column[bool]:
    return sa.Column(name, sa.Boolean, nullable=False, default=default)


def _number(name: str, default: int = 0) -> sa.Column[int]:
    return sa.Column(name, sa.Integer, nullable=False, default=default)


def _list(name: str) -> sa.Column[Any]:
    return sa.Column(name, sa.JSON, nullable=False, default=list)


profiles = sa.Table(
    "profiles",
    metadata,
    sa.Column("user_id", sa.String(36), primary_key=True),
    _text("display_name"),
    _text("colour", "violet"),
    _text("language", "en"),
    _text("time_zone"),
    _when("created_at"),
    _when("deleted_at", nullable=True),
    _flag("email_updates", True),
    # Turns emails off from a link in one of them.
    sa.Column("email_token", sa.String(64), nullable=True),
)

sessions = sa.Table(
    "sessions",
    metadata,
    _id(),
    _user("user_id"),
    _text("device"),
    _when("created_at"),
    _when("last_seen_at"),
    _when("revoked_at", nullable=True),
)

weddings = sa.Table(
    "weddings",
    metadata,
    _id(),
    _text("partner_one"),
    _text("partner_two"),
    # undecided, month, range or exact. Only what the family decided is kept.
    _text("date_kind", "undecided"),
    sa.Column("month", sa.String(7)),
    sa.Column("start_date", sa.Date),
    sa.Column("end_date", sa.Date),
    _list("locations"),
    _list("languages"),
    _text("time_zone", "Asia/Kolkata"),
    sa.Column("expected_guests", sa.Integer),
    _text("status", "planning"),
    _user("adults_confirmed_by"),
    _when("adults_confirmed_at"),
    _user("created_by"),
    _when("created_at"),
    _when("deleted_at", nullable=True),
    _when("guests_warned_at", nullable=True),
    _when("guests_erased_at", nullable=True),
    _number("version", 1),
    _number("revision", 1),
)

memberships = sa.Table(
    "memberships",
    metadata,
    sa.Column("wedding_id", sa.ForeignKey("weddings.id"), primary_key=True),
    sa.Column("user_id", sa.ForeignKey("profiles.user_id"), primary_key=True),
    _text("role", "contributor"),
    _text("status", "active"),
    _number("join_order"),
    _when("joined_at"),
    _when("ended_at", nullable=True),
)

member_invitations = sa.Table(
    "member_invitations",
    metadata,
    _id(),
    _wedding(),
    _text("role", "contributor"),
    sa.Column("token_hash", sa.String(64), nullable=False, unique=True),
    _user("created_by"),
    _when("created_at"),
    _when("expires_at"),
    _when("revoked_at", nullable=True),
    sa.Column("email", sa.String(254)),
    _when("used_at", nullable=True),
)

# What each side of the family says about its tradition, in its own words.
tradition_contexts = sa.Table(
    "tradition_contexts",
    metadata,
    sa.Column("wedding_id", sa.ForeignKey("weddings.id"), primary_key=True),
    sa.Column("side", sa.String(8), primary_key=True),
    _text("country"),
    _text("state"),
    _text("district"),
    _text("town"),
    _text("tradition"),
    _text("languages"),
    _list("known_ceremonies"),
    _text("customs"),
)

ceremonies = sa.Table(
    "ceremonies",
    metadata,
    _id(),
    _wedding(),
    _text("name"),
    _list("other_names"),
    # both, one or two
    _text("side", "both"),
    # included or skipped
    _text("status", "included"),
    # ai or family
    _text("origin", "family"),
    _text("why"),
    _number("position"),
    _user("created_by"),
    _when("created_at"),
    _number("version", 1),
)

ceremony_details = sa.Table(
    "ceremony_details",
    metadata,
    _id(),
    _wedding(),
    _to("ceremony_id", "ceremonies.id"),
    _text("kind"),
    # suggestion, to_confirm or confirmed
    _text("state"),
    _text("text"),
    _text("question"),
    _list("options"),
    _list("items"),
    _list("links"),
    # Who told the family, if they agree to be named.
    _text("told_by"),
    _user("confirmed_by", nullable=True),
    _when("confirmed_at", nullable=True),
    _number("position"),
    _number("version", 1),
)

# What a detail said before each change.
detail_versions = sa.Table(
    "detail_versions",
    metadata,
    sa.Column("id", sa.Integer, primary_key=True, autoincrement=True),
    _wedding(),
    _to("detail_id", "ceremony_details.id"),
    _number("version"),
    sa.Column("content", sa.JSON, nullable=False),
    _user("changed_by"),
    _when("changed_at"),
)

ceremony_dependencies = sa.Table(
    "ceremony_dependencies",
    metadata,
    _wedding(),
    sa.Column("ceremony_id", sa.ForeignKey("ceremonies.id"), primary_key=True),
    sa.Column("after_id", sa.ForeignKey("ceremonies.id"), primary_key=True),
)

review_requests = sa.Table(
    "review_requests",
    metadata,
    _id(),
    _wedding(),
    _text("reviewer_name"),
    _text("language", "en"),
    _list("ceremony_ids"),
    sa.Column("token_hash", sa.String(64), nullable=False, unique=True),
    _user("created_by"),
    _when("created_at"),
    _when("expires_at"),
    _when("revoked_at", nullable=True),
)

reviews = sa.Table(
    "reviews",
    metadata,
    _id(),
    _wedding(),
    _to("ceremony_id", "ceremonies.id"),
    _to("request_id", "review_requests.id", nullable=True),
    _text("reviewer_name"),
    _flag("may_name"),
    # A member who typed the answer for someone, for example during a call.
    _user("recorded_by", nullable=True),
    # confirm, correct, different or unknown
    _text("answer"),
    _text("how_done"),
    _text("note"),
    # waiting, accepted or set_aside
    _text("status", "waiting"),
    _user("decided_by", nullable=True),
    _when("created_at"),
)

suggestion_reports = sa.Table(
    "suggestion_reports",
    metadata,
    _id(),
    _wedding(),
    _user("reported_by"),
    _text("reason"),
    _text("words"),
    _text("about"),
    _when("created_at"),
)

events = sa.Table(
    "events",
    metadata,
    _id(),
    _wedding(),
    _to("ceremony_id", "ceremonies.id", nullable=True),
    _text("title"),
    # Local to the event's time zone, so a change to clock rules can't move it.
    sa.Column("date", sa.Date),
    sa.Column("start_time", sa.Time),
    sa.Column("end_time", sa.Time),
    _text("place"),
    _text("address"),
    _text("time_zone"),
    # draft or confirmed
    _text("status", "draft"),
    _text("notes"),
    _number("version", 1),
)

advised_dates = sa.Table(
    "advised_dates",
    metadata,
    _id(),
    _wedding(),
    _to("event_id", "events.id", nullable=True),
    _text("advised"),
    _text("advised_by"),
    _text("calendar"),
    _text("worked_out_for"),
    _user("recorded_by"),
    _when("created_at"),
)

people = sa.Table(
    "people",
    metadata,
    _id(),
    _wedding(),
    _text("name"),
    _text("relationship"),
    _text("notes"),
)

ceremony_roles = sa.Table(
    "ceremony_roles",
    metadata,
    _id(),
    _wedding(),
    _to("ceremony_id", "ceremonies.id"),
    _text("role"),
    _to("person_id", "people.id", nullable=True),
    # possible or confirmed
    _text("status", "possible"),
)

ceremony_items = sa.Table(
    "ceremony_items",
    metadata,
    _id(),
    _wedding(),
    _to("ceremony_id", "ceremonies.id"),
    # material or preparation
    _text("kind", "material"),
    _text("title"),
    _flag("done"),
)

tasks = sa.Table(
    "tasks",
    metadata,
    _id(),
    _wedding(),
    _to("ceremony_id", "ceremonies.id", nullable=True),
    _text("title"),
    _text("details"),
    _text("status", "to_do"),
    sa.Column("due_date", sa.Date),
    _user("created_by"),
    _when("created_at"),
    _number("version", 1),
)

task_owners = sa.Table(
    "task_owners",
    metadata,
    sa.Column("task_id", sa.ForeignKey("tasks.id"), primary_key=True),
    sa.Column("user_id", sa.ForeignKey("profiles.user_id"), primary_key=True),
)

guest_groups = sa.Table(
    "guest_groups",
    metadata,
    _id(),
    _wedding(),
    _text("name"),
)

group_events = sa.Table(
    "group_events",
    metadata,
    sa.Column("group_id", sa.ForeignKey("guest_groups.id"), primary_key=True),
    sa.Column("event_id", sa.ForeignKey("events.id"), primary_key=True),
)

households = sa.Table(
    "households",
    metadata,
    _id(),
    _wedding(),
    _text("name"),
    _number("adults", 1),
    _number("children"),
    _to("group_id", "guest_groups.id", nullable=True),
    _text("language", "en"),
    # Digits only, with the country code first.
    _text("phone"),
    # Whether it has events of its own, in place of its group's.
    _flag("own_events"),
    _flag("no_more_messages"),
    # The link is rebuilt from this and a secret that isn't in the database.
    sa.Column("link_salt", sa.String(64), nullable=False),
    sa.Column("link_hash", sa.String(64), nullable=False, unique=True),
    _when("link_made_at"),
    _when("link_revoked_at", nullable=True),
    _when("created_at"),
)

household_events = sa.Table(
    "household_events",
    metadata,
    sa.Column("household_id", sa.ForeignKey("households.id"), primary_key=True),
    sa.Column("event_id", sa.ForeignKey("events.id"), primary_key=True),
)

invitations = sa.Table(
    "invitations",
    metadata,
    sa.Column("wedding_id", sa.ForeignKey("weddings.id"), primary_key=True),
    _text("design", "garland"),
    _text("colour", "rose"),
    # en, hi or both
    _text("language", "en"),
    _text("heading_en"),
    _text("message_en"),
    _text("heading_hi"),
    _text("message_hi"),
    # Whether AI wrote words that nobody has checked yet.
    _flag("unchecked_en"),
    _flag("unchecked_hi"),
    _text("hosts"),
    sa.Column("reply_by", sa.Date),
    _number("version", 1),
)

# Each approval keeps the exact words, events and list that were approved.
approvals = sa.Table(
    "approvals",
    metadata,
    _id(),
    _wedding(),
    sa.Column("fingerprint", sa.String(64), nullable=False),
    sa.Column("content", sa.JSON, nullable=False),
    _user("approved_by"),
    _when("approved_at"),
)

# A member's own mark that they sent an invitation. It isn't proof of delivery.
shares = sa.Table(
    "shares",
    metadata,
    _id(),
    _wedding(),
    _to("household_id", "households.id"),
    _to("approval_id", "approvals.id"),
    _user("shared_by"),
    _when("shared_at"),
)

rsvps = sa.Table(
    "rsvps",
    metadata,
    sa.Column("household_id", sa.ForeignKey("households.id"), primary_key=True),
    _wedding(),
    _text("dietary"),
    _text("access_needs"),
    _text("note"),
    # The member who typed a reply that came some other way.
    _user("entered_by", nullable=True),
    _when("replied_at"),
)

rsvp_answers = sa.Table(
    "rsvp_answers",
    metadata,
    sa.Column("household_id", sa.ForeignKey("households.id"), primary_key=True),
    sa.Column("event_id", sa.ForeignKey("events.id"), primary_key=True),
    # yes, no or maybe
    _text("answer"),
    _number("attending"),
)

activity = sa.Table(
    "activity",
    metadata,
    sa.Column("id", sa.Integer, primary_key=True, autoincrement=True),
    _wedding(),
    # Nobody, when a guest or reviewer acted through a link.
    _user("actor_id", nullable=True),
    _text("kind"),
    _text("text"),
    _when("created_at"),
)

notifications = sa.Table(
    "notifications",
    metadata,
    sa.Column("id", sa.Integer, primary_key=True, autoincrement=True),
    sa.Column("user_id", sa.ForeignKey("profiles.user_id"), nullable=False, index=True),
    _wedding(),
    _user("actor_id", nullable=True),
    _text("kind"),
    _text("text"),
    _text("page"),
    _when("created_at"),
    _when("read_at", nullable=True),
    _when("emailed_at", nullable=True),
)

muted_notifications = sa.Table(
    "muted_notifications",
    metadata,
    sa.Column("user_id", sa.ForeignKey("profiles.user_id"), primary_key=True),
    sa.Column("kind", sa.String(20), primary_key=True),
)

ai_drafts = sa.Table(
    "ai_drafts",
    metadata,
    _id(),
    _wedding(),
    _user("requested_by"),
    _to("ceremony_id", "ceremonies.id", nullable=True),
    _text("kind"),
    _text("language", "en"),
    _text("status", "pending"),
    _text("error"),
    sa.Column("result", sa.JSON),
    _text("model"),
    _text("prompt_version"),
    _number("tokens_in"),
    _number("tokens_out"),
    sa.Column("cost_usd", sa.Numeric(12, 6), nullable=False, default=0),
    _number("milliseconds"),
    _when("created_at"),
)

export_log = sa.Table(
    "export_log",
    metadata,
    sa.Column("id", sa.Integer, primary_key=True, autoincrement=True),
    _wedding(),
    _user("exported_by"),
    _number("households"),
    _when("exported_at"),
)

feedback = sa.Table(
    "feedback",
    metadata,
    _id(),
    _user("user_id"),
    _text("page"),
    _text("text"),
    _when("created_at"),
)

# What a wedding is called: the names of the couple.
wedding_name = weddings.c.partner_one + " & " + weddings.c.partner_two
