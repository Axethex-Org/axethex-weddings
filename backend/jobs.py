"""Regular work, for hosts where the app can't do it by itself. A scheduler asks.

Where the app always runs, these have commands instead: `backend.updates`
and `backend.erase`.
"""

from hmac import compare_digest
from typing import Annotated, Literal

from fastapi import APIRouter, Header
from pydantic import BaseModel

from backend import erase, mail, updates
from backend.config import settings
from backend.errors import Problem, not_found

router = APIRouter()
JOBS = {
    "emails": updates.send_due,
    "erase": erase.erase,
}


class Done(BaseModel):
    count: int


@router.post("/jobs/{job}")
def run_job(
    job: Literal["emails", "erase"],
    authorization: Annotated[str, Header()] = "",
) -> Done:
    """Do some regular work now. Only the scheduler knows the secret."""
    wanted = f"Bearer {settings.cron_secret}"
    if not settings.cron_secret or not compare_digest(
        authorization.encode(), wanted.encode()
    ):
        raise not_found()
    try:
        return Done(count=JOBS[job]())
    except mail.NotSent as error:
        raise Problem(502, "not_sent", "The email service isn't answering.") from error
