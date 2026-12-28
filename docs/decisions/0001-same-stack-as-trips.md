# Use the same technology as AxeThex Trips

- Date: 2026-12-28
- Status: accepted
- Owner: Pankaj

## Context/problem

The first version of [TECH_STACK.md](../TECH_STACK.md) proposed NestJS, Prisma, PostgreSQL, Redis and BullMQ. Trips began with nearly the same proposal and replaced it before building. Trips is now a working product by the same owner, with much of what Weddings needs: sign-in, membership, tasks, notifications, email, limited AI requests and automated checks.

## Options considered

- **NestJS, Prisma and Redis,** as first proposed. One language throughout, but everything is built again, and Redis is one more service to run and pay for.
- **The Trips stack in a separate application,** copying the parts that fit.
- **Add weddings to the Trips application.** The least setup, but guest lists and tradition details would share a database and release schedule with an unrelated product.

## Decision

Use the Trips stack in a separate application: Angular, FastAPI, SQLite locally and PostgreSQL once hosted, Supabase, LangChain on OpenRouter, and Vercel. Copy code from Trips and adapt it. Keep a separate repository, database, Supabase project and keys.

## Consequences and trade-offs

- Work starts from tested code, and one person can maintain both products.
- Fixes to copied code must be made twice. [TECH_STACK.md](../TECH_STACK.md#3-what-comes-from-trips) says when to reconsider a shared package.
- People need a separate account for each product.
- The limits of the Trips stack come too. Vercel's free plan is only for non-commercial use, and rate limits held in memory count separately for each copy of the app.
- Colours and fonts are the same as in Trips. [BRAND.md](../BRAND.md#wedding-accents) adds wedding accents.
