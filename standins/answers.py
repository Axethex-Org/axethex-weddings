"""Fixed suggestions, shaped by the wedding, in place of a model's.

The ceremonies are invented, so nobody can mistake this file for knowledge about a
real tradition.
"""

import json
import re
from typing import Any
from uuid import uuid4

PAGE = "https://example.org/a-page-about-weddings"
MADE_UP = "https://example.org/a-page-that-the-search-never-found"


def _reply(message: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": f"gen-{uuid4().hex[:12]}",
        "object": "chat.completion",
        "created": 0,
        "model": "stand-in",
        "choices": [
            {"index": 0, "message": {"role": "assistant", **message}, "logprobs": None}
        ],
        "usage": {
            "prompt_tokens": 1200,
            "completion_tokens": 400,
            "total_tokens": 1600,
            "cost": 0.0021,
        },
    }


def _data(body: dict[str, Any]) -> list[Any]:
    """Return each piece of data in the request, as the assistant reads it."""
    words = str(body["messages"][-1]["content"])
    return [
        json.loads(each)
        for each in re.findall(r"<data>\n(.*?)\n</data>", words, re.DOTALL)
    ]


def _named(name: str) -> dict[str, Any]:
    """Return a ceremony that the family named and the assistant doesn't know."""
    return {
        "name": name,
        "why": "You told us that your family has this one.",
        "details": [
            {
                "kind": "meaning",
                "state": "to_confirm",
                "question": f"What happens at {name} in your family?",
                "options": ["It's a prayer", "It's a meal together"],
            },
            {
                "kind": "roles",
                "state": "to_confirm",
                "question": f"Who takes part in {name}?",
            },
        ],
    }


def _example(letter: str, day: str) -> dict[str, Any]:
    return {
        "name": f"Example ceremony {letter}",
        "other_names": [f"Sample {letter}"],
        "why": "It suits a family that wants a small gathering.",
        "details": [
            {
                "kind": "meaning",
                "state": "suggestion",
                "text": "An invented ceremony, where both families share a story.",
                "links": [PAGE, MADE_UP],
            },
            {
                "kind": "timing",
                "state": "suggestion",
                "text": f"Usually {day}, in the morning.",
            },
            {
                "kind": "materials",
                "state": "suggestion",
                "text": "A lamp, flowers and somewhere to sit.",
                "items": ["A lamp", "Fresh flowers", "Floor cushions"],
            },
            {
                "kind": "roles",
                "state": "suggestion",
                "text": "Someone welcomes everyone, and someone tells the story.",
                "items": ["Welcomes everyone", "Tells the story"],
            },
            {
                "kind": "variations",
                "state": "to_confirm",
                "question": "Does your family do this at home or somewhere else?",
                "options": ["At home", "Somewhere else"],
            },
        ],
    }


def _explore(data: list[Any]) -> dict[str, Any]:
    context = data[0]
    asked = data[1] if len(data) > 1 and isinstance(data[1], str) else ""
    already = {each["name"] for each in context["ceremonies_already"]}
    named = [
        name
        for side in context["traditions"].values()
        for name in side["known_ceremonies"]
    ]
    letters = "A" if "small" in asked.lower() else "ABC"
    found = [_named(name) for name in dict.fromkeys(named)]
    found += [
        _example(letter, f"{number} days before the wedding")
        for number, letter in enumerate(letters, start=1)
    ]
    return {
        "summary": "A short set of gatherings, with room for what your family knows.",
        "ceremonies": [each for each in found if each["name"] not in already],
        "questions": ["Is there an elder who remembers how this was done?"],
    }


def _ceremony(_: list[Any]) -> dict[str, Any]:
    return {
        "details": [
            {
                "kind": "food",
                "state": "suggestion",
                "text": "Something sweet is often shared afterwards.",
            },
            {
                "kind": "music",
                "state": "to_confirm",
                "question": "Which songs does your family sing?",
            },
        ]
    }


def _tasks(data: list[Any]) -> dict[str, Any]:
    first = next((each["name"] for each in data[0]["ceremonies"]), "")
    return {
        "tasks": [
            {
                "title": "Choose where everyone will sit",
                "ceremony": first,
                "weeks_before": 4,
                "why": "Older relatives may need chairs.",
            },
            {
                "title": "Ask who can help with cooking",
                "weeks_before": 6,
                "why": "It's easier to plan with enough hands.",
            },
        ]
    }


def _wording(data: list[Any]) -> dict[str, Any]:
    one, two = data[0]["couple"]
    if data[0]["language"] == "Hindi":
        return {
            "heading": "सादर निमंत्रण",
            "message": f"{one} और {two} के विवाह के शुभ अवसर पर आप सपरिवार आमंत्रित हैं।",
        }
    return {
        "heading": "Come and celebrate with us",
        "message": f"We invite you to the wedding of {one} and {two}.",
    }


ANSWERS = {
    "ExploreDraft": _explore,
    "CeremonyDraft": _ceremony,
    "TaskDraft": _tasks,
    "WordingDraft": _wording,
}


def answer(body: dict[str, Any]) -> dict[str, Any]:
    """Fill in the schema that the request asks for."""
    name = body["tools"][0]["function"]["name"]
    call = {
        "id": f"call_{uuid4().hex[:12]}",
        "type": "function",
        "function": {"name": name, "arguments": json.dumps(ANSWERS[name](_data(body)))},
    }
    return _reply({"content": None, "tool_calls": [call]})


def search(_: dict[str, Any]) -> dict[str, Any]:
    """Return notes from a web search, with the page that it found."""
    cited = {"url": PAGE, "title": "A page about weddings"}
    return _reply(
        {
            "content": f"Families share a story. {PAGE}",
            "annotations": [{"type": "url_citation", "url_citation": cited}],
        }
    )
