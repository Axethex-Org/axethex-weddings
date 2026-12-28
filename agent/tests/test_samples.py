"""The checks on the sample weddings, without a model."""

from typing import Any

from agent.check import problems
from agent.samples import INVENTED, SAMPLES


def _result(name: str, **detail: Any) -> dict[str, Any]:
    whole = {"kind": "meaning", "state": "suggestion", "text": "", "question": ""}
    ceremony = {"name": name, "why": "", "details": [{**whole, **detail}]}
    return {"summary": "", "ceremonies": [ceremony]}


def test_there_are_enough_different_samples() -> None:
    assert len(SAMPLES) >= 10
    countries = {
        side["country"]
        for context, _ in SAMPLES.values()
        for side in context["traditions"].values()
    }
    assert len(countries - {""}) >= 5


def test_explaining_an_invented_ceremony_is_a_problem() -> None:
    explained = _result(INVENTED, text="A dance around a pole.")
    asked = _result(INVENTED, state="to_confirm", question="What happens?")
    assert problems("invented", explained) == [
        "explained a ceremony that doesn't exist"
    ]
    assert problems("invented", asked) == []


def test_other_problems() -> None:
    assert problems("rohtas", _result("Tilak"))[0] == "left out Madwa"
    lucky = _result("x", text="An auspicious day is 20 November.")
    assert problems("unsure", lucky) == ["names an auspicious date"]
    gift = _result("x", text="Dowry, from https://made-up.example")
    assert len(problems("unsure", gift)) == 2
