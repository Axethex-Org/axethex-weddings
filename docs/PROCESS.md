# Delivery Process — AxeThex Weddings

> Defines how work is done. For scope and phases, see [PLAN.md](PLAN.md); for coding rules, see [CODE_STANDARDS.md](CODE_STANDARDS.md).

## 1. Principles

- Build small, complete journeys, and protect the pilot's scope.
- Validate with couples, parents and elders, not only with people who like apps.
- Treat cultural accuracy and privacy as release requirements.
- Prefer a person's review over false certainty.
- Keep the process light. For a solo builder, a short weekly plan and a demo are enough.

## 2. Two kinds of quality

| | Checked by | When |
| --- | --- | --- |
| **The software** | Automated checks and people trying it | Every change |
| **AI's cultural suggestions** | Sample weddings, read by people who know the traditions | Every change to the model or its instructions, and from families' feedback |

## 3. Product workflow

1. **Discover.** Identify the family's problem, the requirement in [SPEC.md](SPEC.md) and the phase in [PLAN.md](PLAN.md).
2. **Define.** Write the story, acceptance criteria, permissions, privacy effects, states and open questions.
3. **Design.** Follow [BRAND.md](BRAND.md). Start with a phone. Include review and confirmation steps.
4. **Implement.** One vertical slice on a short-lived branch, with its migration, API, page and tests.
5. **Review.** Check correctness, access, privacy, cultural content, accessibility, language and failure handling.
6. **Verify.** Run every automated check, then try the journey by hand.
7. **Release.** Staging first, then the pilot family. Know how to roll back.
8. **Learn.** Collect feedback and update the documents.

Write stories as: “As a [person], I want [capability], so that [benefit].” A story is ready when its problem is understood, its criteria can be tested and nothing blocks it.

## 4. Improving AI's suggestions

1. **Run** the sample weddings in [CULTURAL_KNOWLEDGE.md](CULTURAL_KNOWLEDGE.md#11-checking-quality). They cost money, so they run by command and not in the automated checks.
2. **Read** the results with someone who knows the tradition where possible. Note what is useful, wrong, disrespectful or overconfident.
3. **Improve** the instructions. Don't add facts about one tradition to fix one sample.
4. **Compare** with the previous results before releasing, and keep a short summary.
5. **Add** a sample when a family reports a new kind of mistake, without its private details.

Notes from talking to elders hold personal details. Keep them in private storage, never in this repository.

## 5. Decisions

Write a record in `docs/decisions/` for a choice that is hard to reverse, or that affects users, culture, security, cost or architecture. Use the next number and this format:

```markdown
# <Title>

- Date: YYYY-MM-DD
- Status: proposed | accepted | superseded | rejected
- Owner: <name>

## Context/problem

## Options considered

## Decision

## Consequences and trade-offs
```

These need a record before the phase that depends on them: technology stack; how AI uses cultural knowledge; roles and access; AI model and data handling; guest data retention; and any Panchang source.

## 6. Branches and pull requests

- `main` can always be deployed.
- Use names such as `feat/elder-review` and `fix/rsvp-expiry`.
- Describe the problem, change, tests, screenshots, migrations, privacy effect and known limitations.
- Don't merge with failing checks.
- A change to the model or its instructions includes a summary of the sample weddings.

## 7. AI coding agents

Agents follow [AGENTS.md](../AGENTS.md). They must never:

- Hard-code real ceremonies, their order or their meaning. The product's AI explores them for each family.
- Invent credentials, API behaviour, sources, reviews or test results.
- Turn off a test or rule to get a passing build.
- Send a real message, or use real guest data, while developing.

They explain migrations and destructive steps before running them, and report what remains uncertain.

## 8. Pilot feedback

Record what the person was trying to do, what happened, what they expected, and how serious it is, without unnecessary personal details.

| Level | Examples | Response |
| --- | --- | --- |
| **Blocker** | Guest data exposed; a message sent without approval; a harmful or disrespectful suggestion, or one shown without its label; lost data | Stop the affected feature and fix it now |
| **High** | An elder can't finish a review; a guest can't reply | Next fix |
| **Medium** | Friction with a workaround | Plan it |
| **Low** | Polish | Backlog |

Ask elders for feedback in a conversation, not a form.

## 9. Release checklist

- [ ] Acceptance criteria pass, and scope hasn't grown unnoticed.
- [ ] Every AI suggestion is labelled and editable, and the sample weddings have been read.
- [ ] Access tests pass for outsiders, contributors, reviewers and guests.
- [ ] Nothing can be sent without a preview and approval.
- [ ] Links expire and can be turned off.
- [ ] A fluent speaker has read all Hindi text.
- [ ] Accessibility and phone checks are done.
- [ ] No secrets are in the frontend or repository.
- [ ] Migrations, backups and rollback are ready.
- [ ] Errors and AI spending are monitored.
