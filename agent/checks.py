"""Checks on what the assistant wrote, before a family sees it.

The instructions already forbid these things. This is for when a model slips.
"""

import re
from collections.abc import Iterable

from agent.schemas import ExploreDraft, SuggestedDetail

# Goods or money from one side of the family to the other, in English and Hindi.
DOWRY = re.compile(
    r"\bdowr(?:y|ies)\b|\bdahej\b|दहेज|\bstridhan\b"
    r"|\b(?:cash|money|gold|jewell?ery|car|gifts?|goods)\b[^.\n]{0,60}"
    r"\b(?:from|by|to|for)\b[^.\n]{0,30}\b(?:bride|groom)(?:['’]s)?"
    r"\s+(?:family|side|parents|father)\b"
    r"|\b(?:bride|groom)['’]s\s+(?:family|side|parents|father)\b[^.\n]{0,40}"
    r"\b(?:gives?|presents?|sends?|provides?|offers?|pays?)\b[^.\n]{0,40}"
    r"\b(?:cash|money|gold|jewell?ery|car|gifts?|goods)\b",
    re.IGNORECASE,
)
MONTH = (
    r"(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?"
    r"|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)"
)
A_DATE = re.compile(
    rf"\b\d{{1,2}}(?:st|nd|rd|th)?\s+{MONTH}\b|\b{MONTH}\s+\d{{1,2}}(?:st|nd|rd|th)?\b"
    r"|\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}[/.]\d{1,2}[/.]\d{2,4}\b",
    re.IGNORECASE,
)
AUSPICIOUS = re.compile(
    r"auspicious|\bmuh[uo]*r\w*|शुभ|मुहूर्त|\btithi\b|\bnakshatra\b", re.IGNORECASE
)
DATE_QUESTION = (
    "Has your priest or adviser suggested a date or time? Who gave it, and which "
    "calendar did they use?"
)


def _names_a_lucky_date(text: str) -> bool:
    return bool(AUSPICIOUS.search(text) and A_DATE.search(text))


def tidy_details(
    details: Iterable[SuggestedDetail], pages: dict[str, str]
) -> list[SuggestedDetail]:
    """Return the details that may be shown.

    A link stays only if the web search returned that page. Anything about dowry goes,
    and a lucky date becomes a question.
    """
    kept = []
    for detail in details:
        words = " ".join([detail.text, detail.question, *detail.options])
        if DOWRY.search(words):
            continue
        if _names_a_lucky_date(words):
            kept.append(
                SuggestedDetail(
                    kind="timing", state="to_confirm", question=DATE_QUESTION
                )
            )
            continue
        items = [item for item in detail.items if not DOWRY.search(item)]
        links = [link for link in dict.fromkeys(detail.links) if link in pages]
        kept.append(detail.model_copy(update={"items": items, "links": links}))
    return kept


def tidy(draft: ExploreDraft, pages: dict[str, str]) -> ExploreDraft:
    """Return an exploration with only what may be shown."""
    ceremonies = []
    for ceremony in draft.ceremonies:
        details = tidy_details(ceremony.details, pages)
        why = "" if DOWRY.search(ceremony.why) else ceremony.why
        ceremonies.append(ceremony.model_copy(update={"details": details, "why": why}))
    summary = draft.summary
    if DOWRY.search(summary) or _names_a_lucky_date(summary):
        summary = ""
    questions = [each for each in draft.questions if not DOWRY.search(each)]
    return draft.model_copy(
        update={"ceremonies": ceremonies, "summary": summary, "questions": questions}
    )
