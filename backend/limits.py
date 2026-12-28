"""Limits on how often someone can do something, kept in memory."""

import time
from collections import defaultdict, deque
from threading import Lock

from starlette.requests import Request

from backend.config import settings
from backend.errors import Problem

_seen: dict[tuple[str, str], deque[float]] = defaultdict(deque)
_lock = Lock()
MOST_KEPT = 10_000


def limit(action: str, who: str, most: int, seconds: int) -> None:
    """Refuse an action done more than `most` times in the last `seconds`."""
    current = time.monotonic()
    with _lock:
        if len(_seen) > MOST_KEPT:
            _forget_old(current)
        times = _seen[action, who]
        while times and times[0] <= current - seconds:
            times.popleft()
        if len(times) >= most:
            raise Problem(
                429, "too_many", "That's a lot of tries. Please wait a little."
            )
        times.append(current)


def _forget_old(current: float) -> None:
    """Make room. A day is the longest that any limit looks back."""
    for key in [key for key, times in _seen.items() if times[-1] < current - 86_400]:
        del _seen[key]


def client_ip(request: Request) -> str:
    """Return who sent a request, as our own proxies saw it.

    Each proxy adds the address it saw to the end of X-Forwarded-For. Whatever comes
    before those was written by the sender, who can write anything.
    """
    seen = request.headers.get("x-forwarded-for", "").split(",")
    if settings.proxies and len(seen) >= settings.proxies:
        address = seen[-settings.proxies].strip()
        if address:
            return address
    return request.client.host if request.client else ""


def reset() -> None:
    """Forget everything, for the tests."""
    with _lock:
        _seen.clear()
