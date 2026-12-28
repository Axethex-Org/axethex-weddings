# Pilot Plan — AxeThex Weddings

> Defines pilot scope, sequence and acceptance criteria. For requirements, see [SPEC.md](SPEC.md); for the way of working, see [PROCESS.md](PROCESS.md).

**Status:** all six steps are built and pass their automated tests on a laptop. A ticked box below means that a test proves it. Unticked ones need a person, a real phone, the real AI model or a hosted site. D1 to D4, D6 and D8 were decided on 28 December 2026. D5, D7, D9 and D11 were built as proposed, and are still yours to change.

## 1. The pilot in short

**Question:** can a family that is unsure about its traditions reach a wedding plan that its own elders recognise, and invite people to it?

| | |
| --- | --- |
| **Traditions** | Any culture, country, religion or mix. AI explores them from what the family says and asks for |
| **Ceremonies** | No fixed list or number. Where AI isn't sure, it leaves an editable placeholder |
| **Languages** | English throughout. Hindi too for elder reviews, invitations and guest pages. More follow the families who join |
| **Families** | One first, then three to five more |
| **Guests** | Tested with 300 for each wedding. This is a test size, not a limit |
| **Journey** | Create the wedding → discover traditions → build the calendar → organise people and preparations → create invitations → send them and collect RSVPs |

**What makes it different** from a checklist is Phase 2: traditions explored for this family, and elders who add to them. If time runs short, simplify later phases before that one.

**What we take from Trips:** its working foundations, design language and habit of finishing a whole journey at a time. **What is new, and riskier:** cultural accuracy, guests who never signed up, and messages that can't be unsent.

## 2. Decisions to review

D5, D7, D9 and D11 were built as proposed. Changing one now means changing the app.

| ID | Decision | Why | Status |
| --- | --- | --- | --- |
| **D1** | Use the Trips stack in a separate application. See [decision 0001](decisions/0001-same-stack-as-trips.md) | It replaces the NestJS proposal, which Trips also dropped | Accepted |
| **D2** | Support any culture from the start, with ceremonies suggested by AI. No fixed place, list or number | Every culture and country has its own traditions | Accepted |
| **D3** | Start from AI's knowledge, without outside review. Where it is confused, it creates an editable placeholder | Families get help at once, and correct what they know | Accepted |
| **D4** | Let AI explore and decide what to suggest, from the family's information and request. See [decision 0002](decisions/0002-ai-explores-traditions.md) | Suggestions fit the family, not a template | Accepted |
| **D5** | No calculated auspicious dates. The family records what its own authority advised | Published calendars disagree widely. See [CULTURAL_KNOWLEDGE.md](CULTURAL_KNOWLEDGE.md#6-dates-and-muhurta) | Proposed |
| **D6** | Share invitations to WhatsApp only, one household at a time, with no delivery notifications. A link can also be copied | No provider, templates or charges, and the message comes from someone the guest knows | Accepted |
| **D7** | Elders review through a link, without an account | An account would lose the people we most need | Proposed |
| **D8** | Leave budget and open questions to Wedding Guide until after the pilot | The six-step journey doesn't need them | Accepted |
| **D9** | Erase guests' contact details 90 days after the last event, after a reminder to export | They are other people's details, and their purpose has ended | Proposed |
| **D10** | Practise with a wedding that has already happened before supporting a real one | The family knows the right answers, and mistakes do no harm | Proposed |
| **D11** | Leave the wedding-day view until after the pilot. Printed ceremony sheets cover the day | The six-step journey ends with RSVPs | Proposed |

## 3. Who and when

### Pilot families

| Stage | Who | What it proves |
| --- | --- | --- |
| **A. Rehearsal** | One family you know, rebuilding a wedding it has already held, with an elder if possible. Your own Bihar example fits well | Suggestions are useful, placeholders fall in the right places, and the journey works |
| **B. First real wedding** | One family with an upcoming wedding, whom you know well | It holds up when it matters |
| **C. Small group** | Three to five families from different cultures or countries, including one mixed wedding | It works beyond the first tradition |

### Timing

The software can move at its own pace, but real weddings have seasons, which differ between cultures. For a Hindu wedding, three calendars checked on 28 December 2026 agree on a gap in dates from about July to early November 2027, though not on its exact edges.

- **Stage A** can start as soon as Phase 2 works. It doesn't depend on the season.
- **Stage B** needs a family whose wedding is far enough away to plan and invite with the app. For a Hindu wedding, that means one before the July gap if the family is found early, or in November or December 2027.
- **Stage C** can overlap with Stage B once no blockers remain.
- **Book the legal review early.** The main duties of India's data protection rules are reported to apply from May 2027. That comes from a search summary, so a lawyer must confirm the date and what applies.

Add dates to the phases once the Stage B family is known.

### What you need to provide

| Item | Needed for |
| --- | --- |
| People from a few different cultures to read sample results | Phase 2 |
| A past wedding to rebuild, and that family's agreement | Stage A |
| Someone fluent in Hindi, to check text | Phase 0 |
| A Supabase project and an OpenRouter key with a spending cap, separate from Trips | Phase 0 |
| `weddings.axethex.com` and an email sending address, for accounts and members | Before Stage B |
| A family with a wedding coming up | Stage B |
| A lawyer to review the privacy notice | Before Stage B |

## 4. How it works

### Permissions

The server checks every request against this table.

| Action | Organiser | Coordinator | Contributor | Reviewer (link) | Guest (link) |
| --- | --- | --- | --- | --- | --- |
| See ceremonies, calendar and tasks | Yes | Yes | Yes | Only ceremonies asked about | — |
| Add family notes; do tasks | Yes | Yes | Yes | — | — |
| Review a ceremony | Yes | Yes | Yes | Yes | — |
| Include, change or skip a ceremony; accept a review | Yes | Yes | — | — | — |
| Confirm dates and roles | Yes | Yes | — | — | — |
| See guests, contact details and replies | Yes | Yes | Totals only | — | Own household |
| Edit guests; import and export | Yes | Yes | — | — | — |
| Approve and share invitations | Yes | Yes | — | — | — |
| Reply to an invitation | For a guest | For a guest | — | — | Own household |
| Invite and remove members; change roles | Yes | — | — | — | — |
| Transfer or delete the wedding | Yes | — | — | — | — |

### Discovering a tradition

1. The family says where each side comes from, what it already knows and what it wants.
2. AI explores, using its own knowledge and a web search if the family allows it. It asks about anything that would change the result.
3. It returns ceremonies. Each detail is a suggestion or a placeholder with a question.
4. The family includes, changes or skips each one, fills in placeholders, or asks again.
5. If it wants, an elder answers through a link, or on the phone with a relative who types.
6. What someone confirms becomes the family's version, and AI never overwrites it.

### Sharing an invitation

1. *Draft:* choose a design, language, events and households.
2. *Approved:* a coordinator has seen the preview and approved that exact version and list.
3. *Shared:* WhatsApp opens for each household. The coordinator sends the message there, then marks it as shared.
4. *Replied:* the household has answered through its own link, or a coordinator has entered its answer.

Changing the invitation or the list returns it to draft.

## 5. Phases

| Phase | Outcome | Requirements | Needs |
| --- | --- | --- | --- |
| 0 | Foundation | NFR-3, 4, 5, 9 | — |
| 1 | Create the wedding | 7.1, 7.2 | 0 |
| 2 | Discover traditions, with elders | 7.3, 7.4, 7.10 | 1 |
| — | **Stage A starts** | | 2 |
| 3 | Build the calendar | 7.5 | 2 |
| 4 | Organise people and preparations | 7.6 | 3 |
| 5 | Create invitations | 7.7, 7.8 (create and approve) | 3 |
| 6 | Send invitations and collect RSVPs | 7.8 (send), 7.9 | 5 |
| — | **Launch, then Stages B and C** | Section 8 of the spec | 1 to 6 |

Numbers such as 7.3 refer to sections of [SPEC.md](SPEC.md#7-functional-requirements). Requirements marked *later* there are not part of any phase.

**In every phase:**

- Finish with something you can use on staging, and stop for your review.
- Build the manual path first. AI is added on top.
- Test each new operation as every role in the permission table, and as an outsider.
- Check pages at 360px and 1280px, by keyboard and with an accessibility scan.

### Phase 0 — Foundation

**Goal:** remove the biggest unknowns, and have a project ready to build on.

- Set up the project from Trips, with `.gitignore` first, then checks, CI, stand-ins and staging.
- Bring over the Trips colours and fonts, add the wedding accents, and test headings, body text and one invitation design in Hindi.
- Try exploring traditions by command, before any page exists: write the instructions and reply format, and run the [sample weddings](CULTURAL_KNOWLEDGE.md#11-checking-quality).
- Compare models on those samples, on Hindi and on cost.
- Write the threat model and the facts for a privacy notice.

**Exit criteria:**

- [ ] Every check passes on a fresh copy with no `.env` file, and in CI.
- [ ] The sample weddings run, and you judge at least eight in ten useful and none disrespectful.
- [ ] The invented ceremony name becomes a placeholder, not an explanation.
- [ ] No sample contains an invented source, an auspicious date or gifts due.
- [ ] The cost of exploring a wedding is measured, and a limit for each account is chosen.
- [ ] A fluent reader accepts the Hindi samples and how they look.

### Phase 1 — Create the wedding

**Goal:** a family has a private place to plan.

- [x] An organiser creates a wedding knowing only the couple's names.
- [x] Each side of the family can describe its own tradition, or skip it. Nothing is filled in from names or places.
- [x] A relative joins through a link with the role they were given.
- [x] Someone from another wedding gets “not found” for every operation.
- [x] A removed member loses access on their next request.
- [x] The organiser can't leave without handing over.
- [ ] An older relative creates or joins a wedding on their own phone without help.

### Phase 2 — Discover traditions, with elders

**Goal:** the family has a set of ceremonies that it understands and its elders recognise.

- [ ] Families from at least five different cultures or countries, and one mixed couple, each get suggestions that fit them.
- [ ] A request in the family's own words changes the result, such as fewer days or a custom to keep.
- [x] Every detail shows whether it is an AI suggestion, to confirm, or confirmed.
- [ ] Unsure details and unknown ceremony names become editable placeholders, listed together as questions.
- [x] Asking again never changes something the family confirmed.
- [x] A link shown as a source was really found by the search.
- [x] Skipping a ceremony gives no warning.
- [ ] An elder reviews one in Hindi on a phone, without an account, and can see nothing else.
- [x] A relative records an elder's answers from a call, marked as such.
- [x] Two elders who disagree are both kept, and the family chooses.
- [ ] A family note never appears in another wedding or its suggestions.
- [x] With AI switched off, all of this still works by hand.

**Checkpoint:** begin Stage A here. If the family doesn't recognise the result as its own wedding once it has made its edits, fix that before building further.

### Phase 3 — Build the calendar

**Goal:** the family knows what happens when, and in what order.

- [x] Ceremonies can be ordered and dated, with “not decided” and draft dates.
- [x] The app warns about overlaps and broken dependencies, and lets the family continue.
- [x] An advised date shows who gave it, their calendar and the place. The app gives no opinion on it.
- [x] Times are right for a relative in another country.
- [ ] No page or AI reply suggests an auspicious date.

### Phase 4 — Organise people and preparations

**Goal:** every ceremony has people and preparations that the family has agreed on.

- [ ] Possible roles look different from confirmed ones, and anyone can be given any role.
- [ ] A family can turn suggested materials and tasks into its own list, and ignore the rest.
- [x] Each member sees their own tasks and due dates.
- [ ] A printed ceremony sheet is clear in English and with names in Hindi.
- [ ] No list suggests gifts or money due from one side of the family.
- [x] Emails about changes come at most once an hour and can be turned off.

### Phase 5 — Create invitations

**Goal:** the right people are listed, and the family is proud of its invitation.

- [x] A file of 300 guests imports with a preview, clear errors and duplicates flagged.
- [x] A contributor can't see a guest's name or phone number.
- [ ] The family makes an invitation in English, Hindi or both from at least three designs.
- [ ] AI wording and translations stay marked until someone reviews them, and no guest details are sent to the model.
- [x] Different groups can be invited to different events.
- [ ] The preview matches what a guest will see on a phone.
- [x] Editing an approved invitation withdraws the approval.

### Phase 6 — Send invitations and collect RSVPs

**Goal:** guests are invited and the family knows who is coming.

- [x] Nothing can be shared without approval, even by calling the API directly.
- [ ] WhatsApp opens with the right person, message and link on a real iPhone and a real Android phone.
- [ ] Someone can work through 50 households without losing their place.
- [ ] No page shows or suggests a delivery or read status.
- [x] A guest without WhatsApp can be given a copied link.
- [ ] A guest replies without an account, for each event, in English or Hindi, and can change the answer.
- [x] A guest's link shows no other household, and stops working when replaced, turned off or expired.
- [x] Totals for each event match a count by hand.
- [x] The app no longer offers to share with a household that wants no more messages.

### Launch

**Goal:** a real family can depend on it.

- [x] The whole journey passes as one automated test, with two coordinators, an elder and three households.
- [ ] Stage A is complete and its blockers are fixed.
- [ ] A lawyer has reviewed the privacy notice and the decision on erasing guests' details.
- [ ] A person has reviewed the threat model.
- [ ] Restoring a backup and rolling back a release have both been tried.
- [ ] Alerts work for errors and AI spending.
- [ ] Every item in the [release checklist](PROCESS.md#9-release-checklist) is ticked.

## 6. After the pilot

Choose using what the pilot shows. Likely candidates:

1. **A shared library** of traditions that families agree to share and others have reviewed, for AI to draw on.
2. **Elders' voices:** recorded stories and songs, kept with consent.
3. **Wedding Guide:** chat about the plan and traditions.
4. **Wedding-day view,** then keepsakes.
5. **Budget.**
6. **Panchang data** from a validated and licensed source.
7. **Invitations by email,** or automated WhatsApp messages through the official platform.

## 7. How we judge the pilot

Three stages with a handful of families give strong stories, not statistics. The targets below are starting points to agree on.

| Question | Good enough to continue |
| --- | --- |
| Do families recognise their traditions? | In Stage A, the family and any elder find no serious error left after their edits |
| Are suggestions useful? | Families keep or adapt more suggestions than they skip |
| Are placeholders honest? | Mistakes were mostly marked “to confirm”, not stated as suggestions |
| Does the family learn something? | Someone in most families names something about their own tradition that they didn't know |
| Does the plan get used? | Every included ceremony has confirmed people and preparations |
| Do guests reply? | Most invited households reply through their link, not by phone |
| Is it safe? | No guest details exposed, nothing shared without approval, and no hurtful suggestion |
| Would they want it again? | Most families would recommend it for a relative's wedding |

**Stop and rethink** if families often find confident mistakes, or stop trusting the suggestions. AI would then need reviewed knowledge to draw on before the product grows.

## 8. Risks

| Risk | What we do about it |
| --- | --- |
| AI is confidently wrong about a tradition | Labels on every detail, placeholders, elder review, sample weddings and reports |
| Suggestions are generic or stereotyped | Ask for local context, follow the family's request, and test with varied cultures |
| Families trust AI too much | Suggestions look different from confirmed details, and questions are gathered for an elder |
| Exploring costs too much | A limit for each account, measured costs and a spending cap |
| Elders find it hard to use | No account, one question at a time, Hindi, or a relative on the phone |
| A disagreement hurts the family | Keep both versions, neutral words, and the family decides |
| A family relies on a wrong date | The app never suggests one, and shows who advised it |
| Guest details leak | Few people can see them, separate links, tests, and erasure after the wedding |
| A message goes out by mistake | Preview, approval of the exact version, and a person presses send for each household |
| Sending by hand is tiring for large lists | “Next household” button, and several coordinators. Measure it in Stage B |
| Hindi text is wrong or looks broken | A fluent reader, tested fonts, and marked drafts |
| Product is used to pressure one side for gifts, or for a minor's marriage | Never suggested or tracked; adults confirmed at the start |
| Scope grows into a full wedding platform | The six-step journey, and [the deferred list](SPEC.md#5-not-in-the-pilot) |

## 9. Next steps

1. Add an OpenRouter key with a spending cap, run `npm run check:guide`, and read what it says about the sample weddings. This is the biggest unknown left.
2. Ask someone fluent to read the Hindi.
3. Use the app yourself, and review the decisions still marked as proposed.
4. Choose the past wedding for Stage A.
5. Put it on a staging site, so that CI, PostgreSQL, sign-in emails and WhatsApp on real phones can be tried. [RUNNING.md](runbooks/RUNNING.md#hosting) has the steps.
6. Give the lawyer [PRIVACY_DRAFT.md](PRIVACY_DRAFT.md), and have a person review [THREAT_MODEL.md](THREAT_MODEL.md).
