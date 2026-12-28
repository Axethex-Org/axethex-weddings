# AxeThex Weddings — Agent Guide

AxeThex Weddings is a cultural wedding knowledge and planning platform at `weddings.axethex.com`, under the AxeThex parent brand.

## Required reading

Before planning, implementing, reviewing or changing the product, read these in order:

| Order | Document | Source of truth for |
| --- | --- | --- |
| 1 | [BRAND.md](docs/BRAND.md) | How the product looks, sounds and feels |
| 2 | [SPEC.md](docs/SPEC.md) | What the product does |
| 3 | [CULTURAL_KNOWLEDGE.md](docs/CULTURAL_KNOWLEDGE.md) | How traditions are suggested, confirmed and recorded |
| 4 | [TECH_STACK.md](docs/TECH_STACK.md) | Architecture and technology |
| 5 | [CODE_STANDARDS.md](docs/CODE_STANDARDS.md) | Engineering quality |
| 6 | [PLAN.md](docs/PLAN.md) | Sequencing and pilot scope |
| 7 | [PROCESS.md](docs/PROCESS.md) | How work is done |

If implementation reveals a conflict between them, raise it and update the document. Record material decisions in [docs/decisions/](docs/decisions/).

## Product north star

**Traditions remembered. Celebrations perfected.**

Help families understand, plan, coordinate and celebrate weddings in ways that respect their culture, locality, language, family customs and personal choices. The real value is helping the next generation stay connected to traditions they might otherwise lose.

## Non-negotiable principles

- Consumer-first, mobile-first responsive web.
- Culturally humble: never present one family's or one region's practice as universal.
- Explain, don't prescribe. Families choose what to include, adapt or skip.
- Ask for context when it materially changes guidance.
- Do not infer caste, religion, sect, gotra, community or lineage from names, location, language or appearance. Sensitive context is optional, and collected only when volunteered and needed.
- AI assists; families and their chosen advisers make decisions.
- Never fabricate ritual rules, sources, auspicious dates, legal requirements or delivery confirmations.
- Privacy-first for guest lists, phone numbers, relationships, invitations and RSVP data.
- Human confirmation before sending messages or changing confirmed plans.

## Cultural accuracy protocol

[CULTURAL_KNOWLEDGE.md](docs/CULTURAL_KNOWLEDGE.md) has the full rules. In short:

1. Collect relevant context before generating cultural plans.
2. AI may explore any culture from its own knowledge, the family's words and a web search. There is no fixed list of traditions.
3. Mark every detail as an AI suggestion, something to confirm, or confirmed by the family.
4. Ask clarifying questions when details matter.
5. Support elder and adviser review, corrections and private family notes.
6. When AI is unsure or information conflicts, leave an editable placeholder with a question. Don't guess.
7. Do not claim AI-generated dates are religiously authoritative. Muhurta recommendations require a validated calendar source or a qualified human adviser.
8. Do not infer or prescribe family roles based on gender or relationship label.

This freedom belongs to the product's AI at run time, where the family sees the label. Coding agents must not hard-code ceremonies, their order or their meaning, and must use invented ceremonies in tests.

## Agent workflow

For each feature:

1. Identify the requirement in [SPEC.md](docs/SPEC.md) and refer to it by ID, for example `CER-3`.
2. Confirm its phase and acceptance criteria in [PLAN.md](docs/PLAN.md).
3. Assess cultural and privacy risks, and state assumptions. Ask only about decisions that block safe work.
4. Implement the smallest complete vertical slice. Avoid unrelated refactoring.
5. Validate AI output, and require confirmation for external actions.
6. Add the permission, cultural, consent and RSVP tests that apply.
7. Update the documents your change affects.
8. Report changed files, behaviour, tests run, known limitations and follow-up work.

## Pilot north star

**Create a wedding → discover traditions → build the calendar → organise people and preparations → create invitations → send them and collect RSVPs.**

Do not expand the pilot into a vendor marketplace, payment platform or public social network. [SPEC.md](docs/SPEC.md#5-not-in-the-pilot) lists everything that is deferred.
