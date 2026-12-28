"""The sign-in side of an account, which Supabase holds."""

import httpx

from backend.config import settings


def _client() -> httpx.Client:
    key = settings.supabase_secret_key
    return httpx.Client(
        base_url=f"{settings.supabase_url}/auth/v1/admin/users",
        headers={"apikey": key, "Authorization": f"Bearer {key}"},
        timeout=10,
    )


def delete(user_id: str) -> None:
    """Delete someone's sign-in."""
    with _client() as client:
        client.delete(f"/{user_id}").raise_for_status()


def email_of(user_id: str) -> str:
    """Look up someone's address. We keep no copy of our own."""
    with _client() as client:
        return client.get(f"/{user_id}").raise_for_status().json()["email"]
