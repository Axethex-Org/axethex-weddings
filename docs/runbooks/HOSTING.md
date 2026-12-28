# Hosting AxeThex Weddings

> Vercel runs the app, Supabase holds sign-in and the database, and Resend sends email: the same services as Trips, but with **a project and keys of its own for each**. Sections 2 to 5 were done on 28 December 2026, except connecting the repository to Vercel. Until that's done, releases are [made by hand](#8-living-with-it). Backups aren't on yet.

## 1. Before you start

| Check | Why |
| --- | --- |
| Is this non-commercial? | [Vercel's free plan](https://vercel.com/legal/terms) allows nothing else |
| Which GitHub repository will Vercel read? | The free plan [refuses private repositories that an organisation owns](https://vercel.com/docs/git). This one is public, so it works. **Never commit a secret or a family's details** |
| Is there room for another Supabase project? | The free plan allows [two active ones](https://supabase.com/pricing). It has no backups, and pauses a project after a week without use |
| Does OpenRouter's key have a monthly cap and "ZDR only"? | Without a cap, a fault can spend your money. The pilot starts with the key that Trips uses, so the two share one cap, and replacing it affects both |

Keep every secret below in a password manager. Never put one in Git, a chat or a screenshot.

```sh
npm i -g vercel supabase resend-cli
vercel login
supabase login
resend login --web
```

## 2. Resend

`mail.axethex.com` is already set up for Trips. Make two keys that can only send, and only from that domain, so that either can be replaced alone:

- `weddings-supabase`, for sign-up and password emails
- `weddings-app`, for invitations to members, and news

Keep click and open tracking off, because it rewrites the secret links.

## 3. Supabase

1. Create the project in Singapore, next to the app. Leave the password out, so the tool asks for it and it stays out of your shell's history.

   ```sh
   supabase projects create axethex-weddings --org-id <organisation> --region ap-southeast-1
   ```

2. Preview the settings in [config.jsonc](../../supabase/config.jsonc), then push them. They set the address, email, templates and password rules, and close the public data API.

   ```sh
   read -rs RESEND_SUPABASE_KEY && export RESEND_SUPABASE_KEY   # paste the weddings-supabase key
   supabase config diff --remote=<ref>
   supabase config push --remote=<ref>
   ```

3. In the dashboard, check that the JWT signing key is ES256 or RS256. The app refuses the older shared secret.

## 4. Vercel

1. Create the project, but don't deploy yet:

   ```sh
   vercel project create axethex-weddings
   vercel link --project axethex-weddings
   ```

2. Add each setting. Leave the value out, and the tool asks for it.

   ```sh
   vercel env add DATABASE_URL --environment production --sensitive
   ```

   | Setting | Value | Secret |
   | --- | --- | --- |
   | `ENVIRONMENT` | `production` | |
   | `APP_URL` | `https://weddings.axethex.com` | |
   | `SUPABASE_URL` | `https://<ref>.supabase.co` | |
   | `SUPABASE_PUBLISHABLE_KEY` | Supabase, API keys | |
   | `SUPABASE_SECRET_KEY` | The same page | Yes |
   | `DATABASE_URL` | Supabase, Connect, **Transaction pooler**, port 6543 | Yes |
   | `OPENROUTER_API_KEY` | The live key | Yes |
   | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER` | `smtp.resend.com`, `587`, `resend` | |
   | `SMTP_PASSWORD` | The `weddings-app` key | Yes |
   | `EMAIL_FROM` | `AxeThex Weddings <weddings@mail.axethex.com>` | |
   | `LINK_SECRET` | `openssl rand -hex 32` | Yes |
   | `CRON_SECRET` | `openssl rand -hex 32`, a different one | Yes |
   | `WEDDING_STARTERS` | Email addresses that may start a wedding | Yes |
   | `SENTRY_DSN` | Optional. Without it, errors are lost when Vercel's logs expire | |

   **`WEDDING_STARTERS` keeps the pilot invite-only.** It starts empty, so anyone who signs up can start a wedding, with 25 AI requests each. **Save `LINK_SECRET`:** if it's lost or changed, every invitation link already shared stops working.

3. Install [Vercel's GitHub app](https://github.com/apps/vercel) on the organisation that owns the repository, for this repository only. Then connect it under Settings, Git. From then on, **every change to `main` goes live**, so protect `main` in GitHub and require its checks. Other branches aren't built.
4. Deploy, then add the domain:

   ```sh
   vercel deploy --prod
   vercel domains add weddings.axethex.com axethex-weddings
   ```

5. Open `https://weddings.axethex.com/api/v1/health`. It should say `"database":"postgresql"`.

The build stops with a clear message if a setting is missing or a secret is too short. It brings the database up to date by itself.

## 5. Regular jobs

Emails and erasing old guest lists depend on this. In Supabase, turn on **Cron** and **Vault** under Integrations, add a Vault secret named `weddings_cron` with the value of `CRON_SECRET`, then run [schedule.sql](../../deploy/vercel/schedule.sql):

```sh
supabase db query --remote=<ref> --file deploy/vercel/schedule.sql
```

After ten minutes, the newest rows here should say `200`. `404` means that the two secrets differ.

```sql
select created, status_code, content from net._http_response order by created desc limit 5;
```

## 6. Backups

[backup.yml](../../.github/workflows/backup.yml) makes a locked copy every night and keeps 14. It does nothing until you set it up:

1. `brew install age`, then `age-keygen`. Save all of its output in your password manager. Without it, no backup can be opened.
2. In GitHub, make an environment named `backup` that only `main` can use. Add the secret `DATABASE_URL` there, with the **Session pooler** address, port 5432.
3. Add the Actions variable `BACKUP_KEY` with the public key, which starts with `age1`.
4. Run **Backup** under Actions. Then restore it into an empty project, before a real family depends on it:

   ```sh
   age --decrypt --identity <key file> weddings.dump.age > weddings.dump
   pg_restore --no-owner --dbname "<address of the empty project>" --schema public weddings.dump
   ```

   Delete the key file and the opened copy afterwards. They hold guests' details.

A backup can bring back guests who were erased. Run the erase job after any restore.

## 7. Before you invite a family

- [ ] Sign up with Gmail and one other address. Each email arrives, outside spam, and its button works.
- [ ] Reset a password. The same link fails the second time.
- [ ] An address that isn't in `WEDDING_STARTERS` can't start a wedding.
- [ ] Ask for suggestions. They come back, and read well.
- [ ] Share an invitation from an iPhone and an Android phone, and reply to it.
- [ ] `curl https://<ref>.supabase.co/rest/v1/households -H "apikey: <publishable key>"` prints an error.
- [ ] This ends in `429`. Vercel can run several copies of the app, and each counts to 60 alone:

  ```sh
  for i in $(seq 90); do curl -s -o /dev/null -w '%{http_code} ' -H "X-Forwarded-For: 10.1.1.$i" \
    -H 'Content-Type: application/json' -d '{"token":"this-is-not-a-real-invitation"}' \
    https://weddings.axethex.com/api/v1/rsvp/open; done
  ```

- [ ] The jobs answer `200`, and a backup has been restored.
- [ ] A lawyer has read [PRIVACY_DRAFT.md](../PRIVACY_DRAFT.md), and a person has reviewed [THREAT_MODEL.md](../THREAT_MODEL.md).

## 8. Living with it

| To | Do |
| --- | --- |
| Release | Merge to `main`. Before the repository is connected, run `vercel deploy --prod` from a clean copy of `main` |
| Undo a release | Vercel, Deployments, the last good one, **Instant Rollback**. The database stays as it is |
| Replace a key | Make a second one, change it in Vercel, redeploy, check, then delete the first. This doesn't work for `LINK_SECRET` |
| Close the site | `vercel project pause axethex-weddings` |
