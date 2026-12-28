# Threat Model — AxeThex Weddings Pilot

> What could go wrong with families' plans, traditions and guest lists, and what stops it. Review this whenever a change touches sign-in, permissions, links, guests or AI.

- Last reviewed: 2026-12-28, against the code on that date
- Reviewed by: the AI agent that built the pilot. A person still needs to review it before families outside the team join.

## 1. What we protect

| What | Why it matters |
| --- | --- |
| Guest names, phone numbers and replies | They belong to people who never signed up |
| Food and access needs in replies | They can reveal health or religion |
| What a family writes about its traditions | It can reveal religion, community or a private disagreement |
| Dates and places | They show where many people will be, and when homes are empty |
| Accounts and links | They open everything above |

## 2. Where trust changes

```text
Members' browsers ───┐
Guests and elders ───┴─(1)── Our API ──(2)── PostgreSQL
                                ├──(3)── Supabase Auth
                                ├──(4)── OpenRouter, the model and its web search
                                └──(5)── Email
Member's browser ──(6)── WhatsApp
```

1. Anything from a browser is untrusted. The API checks who is asking, and what they may do, on every request.
2. Only the API connects to the database. Supabase's public roles are refused every table.
3. The secret Supabase key stays on the server. The browser gets only the publishable key.
4. Everything the model or a web page returns is untrusted.
5. Emails go only to members and people invited to be members, never to guests.
6. A member sends each invitation from their own WhatsApp. We learn nothing about it afterwards.

## 3. Threats and controls

"Tested" means that an automated test fails if the control stops working.

### Access to a wedding

| Threat | Control | Tested |
| --- | --- | --- |
| Someone opens another family's wedding by changing an ID | Membership is looked up first. Outsiders get the same "not found" reply as for a wedding that doesn't exist | Yes, for every wedding operation automatically |
| An ID from another wedding is used inside one's own | Every row is looked up together with its wedding | Yes |
| A contributor reads the guest list | The API refuses it, and gives only totals | Yes, in the API and a browser |
| A removed member keeps reading from an open page | Membership is checked on each request | Yes |
| Someone asks Supabase for the tables with the public key | Row-level security is on for every table, with no policies and no grants | Yes, on PostgreSQL |
| A stolen device stays signed in | Members can end a session from their profile | Yes |

### Links

| Threat | Control | Tested |
| --- | --- | --- |
| Guessing a link | Secrets are long and random or keyed, and tries are limited to 60 a minute from one address | Yes |
| A copy of the database opens guests' links | Only a hash is stored. Rebuilding a link needs `LINK_SECRET`, which isn't in the database | Yes |
| One kind of link is used as another | Each kind is looked up only in its own table | Yes |
| A secret ends up in logs, or at another site | It sits after `#`, reaches the API in a request body, and pages send no referrer. No analytics script runs | Partly: the logs are tested |
| A link lives for ever | Members' links last 14 days and elders' 30. A guest's stops 30 days after the last event, or after 400 days without a date. All can be turned off | Yes, apart from the 400 days |
| Search engines list a private page | Those pages say not to be indexed | Yes |

**Remaining risk:** anyone with a household's link can open its invitation and reply for it. The page asks guests to keep it to themselves. A coordinator can replace it.

### Guests and invitations

| Threat | Control | Tested |
| --- | --- | --- |
| An invitation goes out by mistake | Nothing gives a WhatsApp link until someone approved those exact words, events and list. A person presses send for each household | Yes |
| A guest sees an unfinished change | Guests see the last approved copy, not the draft | Yes |
| A guest sees other households | The page is built from one household only | Yes |
| A message reaches a stranger | Numbers need a country code, and doubtful ones are refused | Yes |
| A name in an exported file runs as a formula | Such cells are escaped, and each export is logged | Yes |
| Guests' details are kept for ever | They are erased 90 days after the last event, and the organiser is told 14 days before | Yes |

**Remaining risk:** if a wedding never gets a date, nothing starts the 90 days. The guest list then stays until someone deletes it or the wedding.

### AI

| Threat | Control | Tested |
| --- | --- | --- |
| Text from a family or a web page gives the model instructions | It is passed as marked data. The model has no tools, can't change anything and never chooses the wedding | Yes, for what we send |
| AI changes the family's plan | It writes drafts. A person includes each one, and a confirmed detail is never replaced | Yes |
| It invents a source | A link is kept only if the search returned that page | Yes |
| It names an auspicious date or gifts due | The reply has no field for them, and sentences that look like them are taken out or turned into a question | Yes, for the wordings we thought of |
| It states a wrong custom with confidence | Labels, placeholders, elder review and a report button. **No program can catch this** | No: people must read real samples |
| Guest details reach the model | Prompts are built from ceremonies and tradition context, never from guests | Yes |
| A web search reveals the family | It gets only places, traditions and ceremony names, and only if the family allows it | Yes |
| Costs run away | 25 requests for each account when hosted, and a spending cap on the key | Yes, apart from the cap, which you set |

**Remaining risk:** tradition notes and requests are free text. If someone types a name or a health detail there, the model sees it.

### The service itself

| Threat | Control | Tested |
| --- | --- | --- |
| Injected scripts | Angular escapes text, and a content security policy blocks other scripts | Partly |
| Another site makes requests as a member | Sign-in uses a header, not a cookie | By design |
| Logs or error reports hold personal content | Logs keep a fixed list of fields. Error reports leave out messages, requests and users | Yes, but not with a real Sentry account |
| Huge or endless requests | Over 1 MB is refused, and a hosted site takes 1,200 a minute from one address | Yes |
| A stranger starts the regular jobs | They need a long secret | Yes |
| Two changes at the same moment damage a reply or a list | Changes to one wedding wait for each other | Yes, on PostgreSQL |
| A hosted site starts with a missing or guessable secret | It refuses to start | Yes |
| Invitations by email are used as spam | 20 a day for each person and 60 overall | Yes, apart from the overall limit |
| A key is committed by accident | `.env` is ignored, and CI scans the history | CI hasn't run yet |

## 4. Known gaps

- Rate limits are kept in memory. They reset when the app restarts, and several copies each count alone. AI and email limits are in the database.
- The live site has had only basic checks. Suggestions from the real model, and error reports, haven't been tried.
- The nightly backup has to be [turned on](runbooks/HOSTING.md#6-backups), and restoring one hasn't been tried.
- No independent security review or penetration test has been done.
