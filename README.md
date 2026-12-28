# AxeThex Weddings

**Traditions remembered. Celebrations perfected.**

AxeThex Weddings is a cultural wedding knowledge and planning platform under the AxeThex brand. It helps families rediscover, understand, organise and celebrate their traditions.

Many families have moved away from their ancestral towns. Relatives are spread across countries, and younger generations may know that a ceremony matters without knowing how, when, why or by whom it is performed. Some no longer have an elder to ask. AxeThex Weddings helps them find that knowledge, record it, and turn it into a wedding.

It is an assistant. It doesn't replace elders, priests or other religious authorities, and the family makes every decision.

## Status

The six-step pilot is built and runs on a laptop. No real family has used it, it isn't hosted, and its suggestions haven't been read with a real AI model. [PLAN.md](docs/PLAN.md#9-next-steps) lists what's left.

## Run it

You need Node.js and [uv](https://docs.astral.sh/uv/), but no accounts or keys.

```bash
uv sync
npm ci
npm run dev
```

Then open <http://localhost:4300>. Without an AI key, suggestions are made-up examples. [RUNNING.md](docs/runbooks/RUNNING.md) covers real suggestions and checks, and [HOSTING.md](docs/runbooks/HOSTING.md) covers going live.

## Pilot

The pilot is a responsive web application for a small group of invited families, from any culture or country. It tests one journey:

> Create a wedding → discover traditions → build the calendar → organise people and preparations → create invitations → send them and collect RSVPs.

AI explores each family's traditions from what it is told and asked for. Its ideas are marked as suggestions, and where it isn't sure it leaves an editable placeholder for the family to fill in.

## Documentation

| Document | Read it for |
| --- | --- |
| [BRAND.md](docs/BRAND.md) | Personality, visual direction, voice and UX principles |
| [SPEC.md](docs/SPEC.md) | Users, journeys and requirements |
| [CULTURAL_KNOWLEDGE.md](docs/CULTURAL_KNOWLEDGE.md) | How traditions are suggested, confirmed and recorded |
| [TECH_STACK.md](docs/TECH_STACK.md) | Architecture and technology choices |
| [CODE_STANDARDS.md](docs/CODE_STANDARDS.md) | Coding, testing, security and accessibility standards |
| [PLAN.md](docs/PLAN.md) | Pilot scope, phases, acceptance criteria and risks |
| [PROCESS.md](docs/PROCESS.md) | Workflow, decisions, reviews and releases |
| [RUNNING.md](docs/runbooks/RUNNING.md) | Running and checking the app |
| [HOSTING.md](docs/runbooks/HOSTING.md) | Putting it on Vercel, and before inviting a family |
| [THREAT_MODEL.md](docs/THREAT_MODEL.md) | What could go wrong, and what stops it |
| [PRIVACY_DRAFT.md](docs/PRIVACY_DRAFT.md) | Facts for a lawyer to review |
| [Decisions](docs/decisions/) | Why significant choices were made |
| [AGENTS.md](AGENTS.md) | Instructions for AI coding agents |

## Relationship to AxeThex Trips

Weddings belongs to the same product family as AxeThex Trips. It shares Trips' colours, fonts and [technology](docs/decisions/0001-same-stack-as-trips.md). It is a separate application with its own data.
