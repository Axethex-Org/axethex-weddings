"""Kinds of value that several operations take."""

from typing import Annotated
from zoneinfo import available_timezones

from pydantic import AfterValidator, Field, StringConstraints


def _time_zone(name: str) -> str:
    if name not in available_timezones():
        raise ValueError("Choose a time zone from the list.")
    return name


Line = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)
]
Words = Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)]
ShortWords = Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)]
TimeZone = Annotated[str, AfterValidator(_time_zone)]


def tidy_list(values: list[str]) -> list[str]:
    """Drop blanks and repeats, and keep the order."""
    return list(dict.fromkeys(value.strip() for value in values if value.strip()))


Names = Annotated[
    list[Annotated[str, StringConstraints(strip_whitespace=True, max_length=120)]],
    AfterValidator(tidy_list),
    Field(max_length=20),
]
