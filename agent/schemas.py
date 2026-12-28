"""What the assistant may answer with.

Every detail is either a suggestion or a question for the family. There is no field
for an auspicious date, a religious ruling or gifts due, so the assistant has nowhere
to put one.
"""

from typing import Annotated, Literal, Self

from pydantic import BaseModel, Field, StringConstraints, model_validator

DetailKind = Literal[
    "meaning",
    "timing",
    "roles",
    "materials",
    "preparations",
    "attire",
    "food",
    "music",
    "variations",
    "other",
]
Short = Annotated[str, StringConstraints(max_length=120)]


class SuggestedDetail(BaseModel):
    """One thing about a ceremony: a suggestion, or a question to ask the family."""

    kind: DetailKind
    state: Literal["suggestion", "to_confirm"] = Field(
        description="to_confirm when you are unsure, or it's for the family to say"
    )
    text: str = Field(default="", max_length=1200, description="For a suggestion")
    question: str = Field(
        default="", max_length=300, description="For to_confirm: one friendly question"
    )
    options: list[Short] = Field(
        default=[], max_length=5, description="Possible answers to the question"
    )
    items: list[Short] = Field(
        default=[],
        max_length=20,
        description="For roles, materials and preparations: each one by itself",
    )
    links: list[str] = Field(
        default=[],
        max_length=4,
        description="Addresses copied from the web pages you were given, if you used "
        "them",
    )

    @model_validator(mode="after")
    def one_or_the_other(self) -> Self:
        """Check that it is a suggestion or a question, and never both."""
        if self.state == "suggestion":
            if not self.text.strip():
                raise ValueError("A suggestion needs its text.")
            self.question, self.options = "", []
        else:
            if not self.question.strip():
                raise ValueError("Something to confirm needs a question.")
            self.text, self.items, self.links = "", [], []
        return self


class SuggestedCeremony(BaseModel):
    """One ceremony or celebration that might suit this family."""

    name: str = Field(min_length=1, max_length=120)
    other_names: list[Short] = Field(default=[], max_length=8)
    side: Literal["both", "one", "two"] = Field(
        default="both", description="The side whose tradition it comes from"
    )
    why: str = Field(max_length=400, description="Why it may suit this family")
    details: list[SuggestedDetail] = Field(min_length=1, max_length=12)


class ExploreDraft(BaseModel):
    """Ceremonies in their usual order, and what else would help to know."""

    summary: str = Field(max_length=800)
    ceremonies: list[SuggestedCeremony] = Field(max_length=16)
    questions: list[Annotated[str, StringConstraints(max_length=300)]] = Field(
        default=[], max_length=5
    )


class CeremonyDraft(BaseModel):
    """More about one ceremony that the family already has."""

    details: list[SuggestedDetail] = Field(min_length=1, max_length=12)


class SuggestedTask(BaseModel):
    """One thing to do before the wedding."""

    title: str = Field(min_length=1, max_length=120)
    details: str = Field(default="", max_length=600)
    ceremony: str = Field(default="", max_length=120, description="Its name, if any")
    weeks_before: int | None = Field(default=None, ge=0, le=104)
    why: str = Field(max_length=300)


class TaskDraft(BaseModel):
    """Tasks that a family could share out."""

    tasks: list[SuggestedTask] = Field(min_length=1, max_length=20)


class WordingDraft(BaseModel):
    """The words of an invitation."""

    heading: str = Field(min_length=1, max_length=200)
    message: str = Field(min_length=1, max_length=1500)


SCHEMAS: dict[str, type[BaseModel]] = {
    "explore": ExploreDraft,
    "ceremony": CeremonyDraft,
    "tasks": TaskDraft,
    "wording": WordingDraft,
    "translate": WordingDraft,
}
