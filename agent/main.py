"""Wedding Guide. It has no tools: it reads what it's given, and answers in a schema."""

import hashlib
import json
from dataclasses import dataclass
from decimal import Decimal
from pathlib import Path
from typing import Any, cast

import httpx
from langchain_core.language_models import BaseChatModel
from langchain_core.messages import AIMessage
from langchain_openai import ChatOpenAI
from pydantic import BaseModel, SecretStr

from agent.checks import tidy, tidy_details
from agent.schemas import SCHEMAS, CeremonyDraft, ExploreDraft
from agent.search import NOTHING, Found

INSTRUCTIONS = (Path(__file__).parent / "instructions.md").read_text(encoding="utf-8")
PROMPT_VERSION = hashlib.sha256(INSTRUCTIONS.encode()).hexdigest()[:12]
MODEL_SECONDS = 100
TRIES = 2
REQUESTS = {
    "explore": "Explore wedding traditions for this family, and suggest ceremonies.",
    "ceremony": "Tell this family more about the ceremony in `this_ceremony`. Return "
    "only details that add something to what it already has.",
    "tasks": "Suggest tasks for the ceremonies this family has confirmed. Leave out "
    "tasks it already has.",
    "wording": "Write the words of this family's invitation, in the language given.",
    "translate": "Translate the heading and message of this family's invitation into "
    "the language given.",
}


class Unusable(Exception):
    """The model didn't return anything that fits the schema."""


@dataclass(frozen=True)
class Suggestion:
    result: dict[str, Any]
    tokens_in: int
    tokens_out: int
    cost_usd: Decimal


def openrouter_model(
    name: str, url: str, key: str, http_client: httpx.Client | None = None
) -> BaseChatModel:
    """Return a model that uses only providers with zero data retention."""
    return ChatOpenAI(
        model=name,
        base_url=url,
        api_key=SecretStr(key),
        reasoning_effort="low",
        timeout=MODEL_SECONDS,
        max_retries=1,
        http_client=http_client,
        # No provider lists this option, and we accept only those that take them all.
        disabled_params={"parallel_tool_calls": None},
        extra_body={
            "provider": {
                "zdr": True,
                "data_collection": "deny",
                "require_parameters": True,
            },
            "usage": {"include": True},
        },
    )


def _data(words: Any) -> str:
    # Closing the tag early is the one way out of it, so the family's text can't.
    return json.dumps(words, ensure_ascii=False, default=str).replace("<", "\\u003c")


def _prompt(kind: str, context: dict[str, Any], note: str, found: Found) -> str:
    parts = [
        REQUESTS[kind],
        f"What the family has told us:\n<data>\n{_data(context)}\n</data>",
    ]
    if note:
        parts.append(f"What the family asks for:\n<data>\n{_data(note)}\n</data>")
    if found.notes:
        pages = {"notes": found.notes, "pages": found.pages}
        parts.append(f"What a web search found:\n<data>\n{_data(pages)}\n</data>")
    return "\n\n".join(parts)


def _cost(message: AIMessage) -> Decimal:
    usage = message.response_metadata.get("token_usage") or {}
    return Decimal(str(usage.get("cost") or 0))


def _checked(result: BaseModel, pages: dict[str, str]) -> BaseModel:
    if isinstance(result, ExploreDraft):
        return tidy(result, pages)
    if isinstance(result, CeremonyDraft):
        # Not validated again, because every detail may have been left out.
        details = tidy_details(result.details, pages)
        return result.model_copy(update={"details": details})
    return result


def suggest(
    kind: str,
    context: dict[str, Any],
    note: str,
    model: BaseChatModel,
    found: Found = NOTHING,
) -> Suggestion:
    """Return suggestions that match the schema for their kind."""
    writer = model.with_structured_output(
        SCHEMAS[kind], method="function_calling", include_raw=True
    )
    messages = [
        ("system", INSTRUCTIONS),
        ("human", _prompt(kind, context, note, found)),
    ]
    replies: list[AIMessage] = []
    parsed: BaseModel | None = None
    for _ in range(TRIES):
        answer = cast(dict[str, Any], writer.invoke(messages))
        replies.append(answer["raw"])
        parsed = answer["parsed"]
        if parsed:
            break
    if not parsed:
        raise Unusable
    usage = [each.usage_metadata for each in replies if each.usage_metadata]
    result = _checked(parsed, found.pages).model_dump(mode="json")
    if found.pages:
        result["pages"] = found.pages
    return Suggestion(
        result=result,
        tokens_in=found.tokens_in + sum(each["input_tokens"] for each in usage),
        tokens_out=found.tokens_out + sum(each["output_tokens"] for each in usage),
        cost_usd=found.cost_usd + sum((_cost(each) for each in replies), Decimal(0)),
    )
