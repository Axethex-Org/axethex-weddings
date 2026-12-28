# Running AxeThex Weddings

## On a laptop

You need Node.js (see [.nvmrc](../../.nvmrc)) and [uv](https://docs.astral.sh/uv/). No accounts or keys.

```bash
uv sync
npm ci
npm run dev
```

| What | Where |
| --- | --- |
| The app | <http://localhost:4300> |
| Emails it would have sent | <http://127.0.0.1:8120/outbox> |
| The API's documentation | <http://localhost:8110/api/docs> |

Stand-ins play the part of Supabase and OpenRouter, so **suggestions are made-up examples until you add a key**. Data is kept in `.local/`.

## Real AI suggestions

Copy `.env.example` to `.env` and set `OPENROUTER_API_KEY`. Use a key of its own, separate from Trips, with a monthly cap. Turn on "ZDR only" in OpenRouter's privacy settings. Then read what the model says about the sample weddings, before any family does:

```bash
npm run check:guide
```

It spends money, and prints the cost.

## Checks

| Command | What it runs |
| --- | --- |
| `npm run check` | Everything below, after a build |
| `npm run check:python` | Style, types and backend tests |
| `npm run check:ts` | Style, types and frontend tests |
| `npm run e2e` | The journey in Chromium and WebKit, with accessibility scans |

No check calls a model or needs a network.

## Hosting

This hasn't been tried yet. [.env.example](../../.env.example) explains each setting.

1. Create a Supabase project that is separate from Trips, in Singapore.
2. Create a Vercel project from this repository, and add the settings. `LINK_SECRET` is required.
3. Run [schedule.sql](../../deploy/vercel/schedule.sql) in Supabase, to start the regular jobs.
4. Choose a Supabase plan with backups, and practise restoring one before a real family joins.

**Keep a copy of `LINK_SECRET` somewhere safe.** Changing or losing it stops every invitation link that was already shared.

## Regular jobs

| Job | How often | What it does |
| --- | --- | --- |
| Emails | Every few minutes | Sends members news, at most once an hour each |
| Erase | Every day | Erases old guest lists and deleted weddings. On a laptop: `uv run -m backend.erase` |
