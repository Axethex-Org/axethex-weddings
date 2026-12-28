# Let AI explore traditions, with editable placeholders where it isn't sure

- Date: 2026-12-28
- Status: accepted
- Owner: Pankaj

## Context/problem

Every culture and country has its own wedding traditions. An earlier draft of the plan limited the pilot to six ceremonies from Rohtas, Bihar, published only after two people from different families had reviewed them. AI could use nothing else. That was careful, but it would have served one district, and waited for reviews before it served anyone.

## Options considered

- **A reviewed library only,** as in the earlier draft.
- **AI explores freely,** and its answers are shown as facts.
- **AI explores freely,** its answers are shown as suggestions, and anything it isn't sure of becomes a placeholder that the family fills in.

## Decision

Take the third option, for any culture, country, religion or mix of them.

- AI works from what the family tells it and asks for, its own knowledge, and a web search when that helps. There is no fixed list of ceremonies or places.
- It decides which ceremonies to suggest, how many, and in what order.
- Where it is confused, or sources disagree, it leaves an editable placeholder with a question. It doesn't guess.
- Everything it writes is marked as an AI suggestion until someone in the family confirms or changes it.
- No outside review is needed before a suggestion is shown.

## Consequences and trade-offs

- The product is useful to any family from the first day.
- AI can be confidently wrong, most of all about small localities, and won't always know that it should leave a placeholder. The label, the family's own check and elder review are the safeguards.
- Quality is measured with sample weddings from different cultures, because there is no library to check against.
- These rules don't change: AI never invents a source or an auspicious date, never infers caste, religion or community, never calls a ceremony compulsory, and never changes the plan by itself.
- What a family confirms stays private to it. A shared, reviewed library can be built later from what families agree to share.
