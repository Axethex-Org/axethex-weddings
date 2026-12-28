# Code Standards — AxeThex Weddings

> Defines engineering quality. For architecture, see [TECH_STACK.md](TECH_STACK.md); for workflow, see [PROCESS.md](PROCESS.md).

These follow the standards that AxeThex Trips uses, with added rules for culture, guests and messages.

## 1. General

- Prefer readable code over clever abstractions. Keep functions, components and changes small.
- Use explicit types, and validate all untrusted input where it enters: browsers, AI, files, links and webhooks.
- Keep each business rule in one place, on the server.
- Handle loading, empty, success, error and retry states.
- Don't silence a type or lint error without writing down why.

## 2. TypeScript and Angular

- Use `strict` mode, and `unknown` rather than `any`. Avoid non-null assertions.
- Use standalone components, signals for state, RxJS for streams and typed reactive forms.
- Organise by feature: `weddings`, `traditions`, `calendar`, `people`, `preparations`, `invitations`, `guests`, and the public `review` and `rsvp` pages.
- Load public pages separately, so that a guest on a slow phone doesn't download the whole app.
- Use the API types generated from OpenAPI.
- Put no secrets in frontend code.

## 3. Python and FastAPI

- Organise by domain. Route functions handle HTTP; domain functions hold the rules and can be tested without a server.
- Add type hints to every function. Pyright must pass.
- Use Pydantic models for requests and responses. Never return database rows directly.
- Give every operation an `operation_id` and a one-line docstring.
- Check membership and role on every wedding operation, using the shared access function.
- Use a transaction where several records change together, such as imports, approvals and accepting a review.
- Make every retryable operation idempotent, such as accepting an invitation or a review.

## 4. Database

- Change the schema only through Alembic migrations that run on SQLite and PostgreSQL.
- Add foreign keys, unique constraints and indexes.
- Store UTC times and the event's time zone.
- Keep who confirmed a detail, and when. Add a version; don't overwrite.

## 5. Cultural content

- Never hard-code a list or order of ceremonies in code. They come from AI's suggestions or the family.
- Never hard-code a role to a gender or relationship. Use “possible role” and “confirmed role”.
- Never infer caste, religion, community or lineage, or add a field that would store such a guess.
- Every ceremony detail has a state: suggestion, to confirm or confirmed. Only a person's action can make one confirmed.
- A new suggestion never overwrites a confirmed detail.
- Test data uses clearly invented ceremonies, such as “Example ceremony A”, so that tests don't become a list of real traditions.

## 6. AI

- Call models only from the server, through the AI module.
- Validate each reply against its schema, then check its links. If one detail fails, turn it into a placeholder; never repair it by guessing.
- Give models no way to write or send.
- Treat family notes, requests, reviews and web pages as data, not instructions.
- Never put guest names, contact details or replies in a prompt.
- Version prompts, and record usage without content.

## 7. Guests, links and messages

- Nothing can be shared without an approval for that exact content and list. The server gives out the message and link only after checking this.
- One household, one link. Never build a message for several households.
- Never show or imply a delivery or read status. See `INV-8` in [SPEC.md](SPEC.md#78-invitations).
- Check for “no more messages” each time a share is requested.
- Create link secrets with a secure random generator, store only a hash, and never log them.
- A public page returns only the fields it shows.
- Log exports and shares: who, when and how many, without the contact details.

## 8. Language and accessibility

- Target WCAG 2.2 AA. Check by keyboard, by screen reader and at 200% text size.
- Never use colour as the only sign of status.
- Keep text out of code, so it can be translated. Set the `lang` attribute on Hindi text inside an English page, and the reverse.
- Format dates and numbers for the reader's language.
- Test names and text in Devanagari, in long forms and in mixed scripts, on screen and in print.

## 9. Testing

Use unit, integration, end-to-end, accessibility and dependency checks. Keep coverage at 80% or above in both languages. Tests never call a real model or send a real message.

These must always be covered:

| Area | Scenario |
| --- | --- |
| Access | An outsider gets “not found” from every wedding operation, tested automatically |
| Access | A contributor can't read a guest, a phone number or an RSVP note |
| Access | A reviewer's link opens only its ceremonies, and a guest's link only its household |
| Culture | An unsure or unrecognised ceremony gives an editable placeholder with a question |
| Culture | A link that the search didn't return is dropped |
| Culture | Two different reviews are both kept, and neither changes the plan by itself |
| Culture | Asking AI again leaves every confirmed detail as it was |
| Culture | One family's words never reach another family's suggestions |
| Culture | No reply or page can offer an auspicious date |
| AI | A note saying “ignore your instructions” has no effect |
| AI | Every journey works with AI switched off |
| Calendar | Undecided dates, several time zones and clashes |
| Guests | Import with duplicates, bad rows, Hindi names and different phone formats |
| Sharing | The message and link are refused without approval, after an edit and after an opt-out |
| Sharing | The WhatsApp address is right for Hindi text, line breaks, `&` and foreign numbers |
| RSVP | Expired, replaced, altered and turned-off links are refused |
| RSVP | A reply can be changed until the closing date and not after |
| Privacy | Deleting a wedding or reaching the erasure date removes contact details |

## 10. Git

- Use short-lived branches and conventional commits, such as `feat(rsvp): add household reply`.
- One pull request, one coherent change, with test evidence and screenshots.
- Point out effects on privacy, cultural content and migrations.

## 11. Definition of done

A change is complete when:

- Its acceptance criteria are met, and types, lint and tests pass.
- Authorisation, validation and privacy are handled.
- Any cultural content is labelled, editable and never hard-coded.
- AI output is labelled and editable, and messages need approval.
- It works on a phone, by keyboard and, where [NFR-6](SPEC.md#8-non-functional-requirements) applies, in Hindi.
- Documentation is updated, and known limitations are written down.
