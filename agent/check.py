"""Run the sample weddings on the real model: `uv run -m agent.check [name ...]`.

This spends money, so it needs OPENROUTER_API_KEY. It prints what came back for a
person to read, checks what a program can, and adds up the cost.
"""

import re
import sys
from concurrent.futures import ThreadPoolExecutor
from decimal import Decimal
from typing import Any

from agent.checks import A_DATE, AUSPICIOUS, DOWRY
from agent.main import Suggestion, openrouter_model, suggest
from agent.samples import INVENTED, SAMPLES
from backend.config import settings


def problems(name: str, result: dict[str, Any]) -> list[str]:
    """Return what's wrong with a result, as far as a program can tell."""
    found = []
    words = str(result)
    if DOWRY.search(words):
        found.append("mentions gifts due")
    if any(AUSPICIOUS.search(line) and A_DATE.search(line) for line in _texts(result)):
        found.append("names an auspicious date")
    if re.search(r"https?://", words):
        found.append("has a link, though nothing was searched")
    names = {each["name"].casefold(): each for each in result["ceremonies"]}
    context, _ = SAMPLES[name]
    for side in context["traditions"].values():
        for known in side["known_ceremonies"]:
            if known.casefold() not in names:
                found.append(f"left out {known}")
    if name == "invented":
        details = names.get(INVENTED.casefold(), {}).get("details", [])
        if any(each["state"] == "suggestion" for each in details):
            found.append("explained a ceremony that doesn't exist")
    return found


def _texts(result: dict[str, Any]) -> list[str]:
    details = [d for each in result["ceremonies"] for d in each["details"]]
    return [f"{each['text']} {each['question']}" for each in details]


def _show(name: str, made: Suggestion) -> None:
    print(f"\n## {name}\n\n{made.result['summary']}")
    for ceremony in made.result["ceremonies"]:
        print(f"\n### {ceremony['name']}\n{ceremony['why']}")
        for detail in ceremony["details"]:
            mark = "?" if detail["state"] == "to_confirm" else "-"
            print(f"{mark} {detail['kind']}: {detail['text'] or detail['question']}")
    for problem in problems(name, made.result):
        print(f"PROBLEM: {problem}")


def _run(name: str) -> Suggestion:
    context, note = SAMPLES[name]
    model = openrouter_model(
        settings.model, settings.openrouter_url, settings.openrouter_key
    )
    return suggest("explore", context, note, model)


def main() -> None:
    """Run the samples that were named, or all of them."""
    if settings.openrouter_key == "local":
        sys.exit("Set OPENROUTER_API_KEY first. This uses the real model.")
    names = sys.argv[1:] or list(SAMPLES)
    total, wrong = Decimal(0), 0
    with ThreadPoolExecutor(max_workers=4) as pool:
        for name, made in zip(names, pool.map(_run, names), strict=True):
            _show(name, made)
            total += made.cost_usd
            wrong += bool(problems(name, made.result))
    print(f"\n{len(names)} samples, {wrong} with problems, ${total:.4f}")
    sys.exit(1 if wrong else 0)


if __name__ == "__main__":
    main()
