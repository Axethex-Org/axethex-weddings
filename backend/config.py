"""Settings from the environment, with local stand-ins as the defaults."""

import os
from dataclasses import dataclass, field
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).parent.parent
STANDINS_URL = "http://127.0.0.1:8120"
OPENROUTER_URL = "https://openrouter.ai/api/v1"
HOSTED = ("staging", "production")
# Enough to explore a wedding several times. Change it once real costs are known.
HOSTED_AI_REQUESTS = 25
# These two are all that protect guests' links and the regular jobs.
SHORTEST_SECRET = 32
NEEDED = (
    "DATABASE_URL",
    "OPENROUTER_API_KEY",
    "SUPABASE_URL",
    "SUPABASE_PUBLISHABLE_KEY",
    "SUPABASE_SECRET_KEY",
    "APP_URL",
    "SMTP_HOST",
    "SMTP_USER",
    "SMTP_PASSWORD",
    "EMAIL_FROM",
    "LINK_SECRET",
)


# A scheduler outside must be able to ask for the work that the app can't start.
NEEDED_SERVERLESS = (*NEEDED, "CRON_SECRET")


@dataclass(frozen=True)
class Settings:
    environment: str
    # The secret ones are left out if the settings are ever printed.
    database_url: str = field(repr=False)
    supabase_url: str
    supabase_publishable_key: str
    supabase_secret_key: str = field(repr=False)
    openrouter_url: str
    openrouter_key: str = field(repr=False)
    model: str
    ai_requests_per_account: int | None
    sentry_dsn: str | None
    app_url: str
    standins_url: str
    smtp_host: str
    smtp_port: int
    smtp_user: str
    smtp_password: str = field(repr=False)
    email_from: str
    wedding_starters: frozenset[str] = field(repr=False)
    # Signs the links that guests get, so the database alone can't rebuild one.
    link_secret: str = field(repr=False)
    proxies: int
    serverless: bool
    cron_secret: str = field(repr=False)

    @property
    def hosted(self) -> bool:
        """Whether real people use this environment."""
        return self.environment in HOSTED


def _ai_requests(environment: str) -> int | None:
    """Return how many AI requests each account gets. None means no limit."""
    if chosen := os.getenv("AI_REQUESTS_PER_ACCOUNT"):
        return int(chosen)
    return HOSTED_AI_REQUESTS if environment in HOSTED else None


def _database_url(environment: str) -> str:
    url = os.getenv("DATABASE_URL")
    if not url:
        folder = ROOT / ".local"
        folder.mkdir(exist_ok=True)
        return f"sqlite:///{folder / 'weddings.db'}"
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            url = "postgresql+psycopg://" + url.removeprefix(prefix)
    if environment in HOSTED and "sslmode=" not in url:
        # Otherwise the driver would fall back to a connection anyone could read.
        url += ("&" if "?" in url else "?") + "sslmode=require"
    return url


def load() -> Settings:
    """Read the settings, and refuse to run a hosted site on stand-ins."""
    if env_file := os.getenv("ENV_FILE", str(ROOT / ".env")):
        load_dotenv(env_file)
    environment = os.getenv("ENVIRONMENT") or "local"
    serverless = bool(os.getenv("SERVERLESS") or os.getenv("VERCEL"))
    needed = NEEDED_SERVERLESS if serverless else NEEDED
    missing = [name for name in needed if not os.getenv(name)]
    if environment in HOSTED and missing:
        raise RuntimeError(f"Set these before running {environment}: {missing}")
    short = [
        name
        for name in ("LINK_SECRET", "CRON_SECRET")
        if 0 < len(os.getenv(name) or "") < SHORTEST_SECRET
    ]
    if environment in HOSTED and short:
        raise RuntimeError(f"Use at least {SHORTEST_SECRET} characters for: {short}")
    openrouter_key = os.getenv("OPENROUTER_API_KEY")
    standins = os.getenv("STANDINS_URL") or STANDINS_URL
    app_url = (os.getenv("APP_URL") or "http://localhost:4300").rstrip("/")
    return Settings(
        environment=environment,
        database_url=_database_url(environment),
        supabase_url=(os.getenv("SUPABASE_URL") or standins).rstrip("/"),
        supabase_publishable_key=os.getenv("SUPABASE_PUBLISHABLE_KEY") or "local",
        supabase_secret_key=os.getenv("SUPABASE_SECRET_KEY") or "local-secret",
        openrouter_url=OPENROUTER_URL if openrouter_key else f"{standins}/openrouter",
        openrouter_key=openrouter_key or "local",
        model=os.getenv("MODEL_NAME") or "openai/gpt-6-luna",
        ai_requests_per_account=_ai_requests(environment),
        sentry_dsn=os.getenv("SENTRY_DSN") or None,
        app_url=app_url,
        standins_url=standins,
        smtp_host=os.getenv("SMTP_HOST") or "",
        smtp_port=int(os.getenv("SMTP_PORT") or 587),
        smtp_user=os.getenv("SMTP_USER") or "",
        smtp_password=os.getenv("SMTP_PASSWORD") or "",
        email_from=os.getenv("EMAIL_FROM") or "AxeThex Weddings <weddings@example.com>",
        link_secret=os.getenv("LINK_SECRET") or "local-link-secret",
        wedding_starters=frozenset(
            os.getenv("WEDDING_STARTERS", "").lower().replace(",", " ").split()
        ),
        proxies=int(os.getenv("PROXIES") or (1 if environment in HOSTED else 0)),
        serverless=serverless,
        cron_secret=os.getenv("CRON_SECRET") or "",
    )


settings = load()
