"""Secrets in links, for people who have no account.

A secret goes after the # in an address, so browsers never send it to a server by
themselves. Only a hash of it is stored.
"""

import hashlib
import hmac
import secrets
from typing import Annotated

from pydantic import StringConstraints

from backend.config import settings

Secret = Annotated[str, StringConstraints(min_length=20, max_length=100)]


def new_secret() -> str:
    """Return a secret that can't be guessed."""
    return secrets.token_urlsafe(32)


def hashed(secret: str) -> str:
    """Return what to store in place of a secret."""
    return hashlib.sha256(secret.encode()).hexdigest()


def guest_secret(household_id: str, salt: str) -> str:
    """Rebuild a household's secret, so a member can share the same link again.

    It needs a key that isn't in the database, so a copy of that opens nothing.
    """
    words = f"guest:{household_id}:{salt}".encode()
    return hmac.new(settings.link_secret.encode(), words, "sha256").hexdigest()
