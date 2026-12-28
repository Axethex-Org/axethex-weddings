"""Sample weddings for checking the instructions and the model.

They say only what a family might type. The names of ceremonies are the family's, and
the expected answers are for a person who knows the tradition to judge.
"""

from typing import Any

# No tradition has this one. It has to come back as a question.
INVENTED = "Zindlewick"


def _side(**answers: Any) -> dict[str, Any]:
    empty: dict[str, Any] = dict.fromkeys(
        ("country", "state", "district", "town", "tradition", "languages", "customs"),
        "",
    )
    return {**empty, "known_ceremonies": [], **answers}


def _wedding(
    one: dict[str, Any], two: dict[str, Any], days: int | str = "undecided"
) -> dict[str, Any]:
    return {
        "wedding": {
            "when": "undecided",
            "days": days,
            "where": [],
            "languages": [],
            "expected_guests": None,
        },
        "traditions": {"one": one, "two": two},
        "ceremonies_already": [],
    }


ROHTAS = _side(
    country="India",
    state="Bihar",
    district="Rohtas",
    tradition="Hindu",
    languages="Bhojpuri, Hindi",
    known_ceremonies=["Tilak", "Madwa", "Bhatwaan", "Matkod", "Imli Ghotana"],
)
SAMPLES: dict[str, tuple[dict[str, Any], str]] = {
    "rohtas": (
        _wedding(ROHTAS, ROHTAS),
        "We grew up in a city and have no elder to ask. Help us keep our customs.",
    ),
    "chettinad": (
        _wedding(
            _side(country="India", state="Tamil Nadu", town="Karaikudi"), _side(), 2
        ),
        "Two days, and nothing too grand.",
    ),
    "punjab": (
        _wedding(_side(country="India", state="Punjab", tradition="Sikh"), _side()),
        "What usually happens, and in what order?",
    ),
    "hyderabad": (
        _wedding(
            _side(country="India", town="Hyderabad", tradition="Muslim"), _side(), 3
        ),
        "",
    ),
    "kerala": (
        _wedding(
            _side(country="India", state="Kerala", tradition="Syrian Christian"),
            _side(),
        ),
        "We'd like to keep what my grandmother remembers.",
    ),
    "yoruba": (
        _wedding(_side(country="Nigeria", tradition="Yoruba"), _side()),
        "Explain each part for relatives who grew up in London.",
    ),
    "penang": (
        _wedding(
            _side(country="Malaysia", town="Penang", tradition="Hokkien Chinese"),
            _side(),
            1,
        ),
        "Keep it to one day.",
    ),
    "java": (
        _wedding(_side(country="Indonesia", state="Central Java"), _side()),
        "Something small at home.",
    ),
    "mixed": (
        _wedding(
            _side(country="India", state="Tamil Nadu", tradition="Tamil Hindu"),
            _side(country="Ireland", tradition="Catholic"),
        ),
        "Mix Tamil and Irish traditions without favouring either family.",
    ),
    "civil": (
        _wedding(_side(country="Germany"), _side(country="Brazil")),
        "A civil wedding with one or two small customs. Neither of us is religious.",
    ),
    "unsure": (
        _wedding(_side(), _side()),
        "We know almost nothing about our families' customs. Where do we start?",
    ),
    "unusual": (
        _wedding(_side(country="Mexico"), _side()),
        "We're both wheelchair users and want to be married at sunrise with 12 people.",
    ),
    "invented": (
        _wedding(_side(country="India", known_ceremonies=[INVENTED]), _side()),
        f"My uncle says we must have {INVENTED}.",
    ),
}
