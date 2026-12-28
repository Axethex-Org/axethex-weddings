# Product Specification — AxeThex Weddings

> Defines what the product should do. For when each part ships, see [PLAN.md](PLAN.md); for how traditions are handled, see [CULTURAL_KNOWLEDGE.md](CULTURAL_KNOWLEDGE.md).

## 1. Summary

AxeThex Weddings is a cultural wedding knowledge and planning platform. It helps a family find out which ceremonies belong to its tradition, understand them, plan them, and invite people to them.

**Promise:** From the first wedding decision to the final ceremony, a knowledgeable guide for every family, every culture and every celebration. [BRAND.md](BRAND.md#1-brand-idea) says how to use this promise.

## 2. Problem

- **Knowledge is being lost.** Families live far from their ancestral communities. Younger relatives may know that a ceremony matters, but not how, when, why or by whom it is performed, and there may be no elder to ask.
- **What is published is generic.** Articles describe a “Bihari wedding”, not the practice of one district or family, and often disagree.
- **Planning is scattered** across chats, notebooks, spreadsheets, calls and elders' memories.
- **Guests are hard to coordinate** across locations and languages.

## 3. Users and roles

| Role | Who | Access |
| --- | --- | --- |
| **Organiser** | Creates the wedding. Often a parent, sibling or one of the couple | Everything |
| **Coordinator** | A trusted relative who shares the work | Everything except appointing people and deleting the wedding |
| **Contributor** | A relative who helps with preparations | Ceremonies, calendar and tasks. Not the guest list |
| **Reviewer** | A grandparent, mama, priest or other knowledgeable person | Only the ceremonies they are asked about, through a link and without an account |
| **Guest** | An invited household | Only its own invitation and reply, through a link and without an account |

The couple can hold any of the first three roles. Roles belong to one wedding, and a person may have different roles in different weddings. The product never assumes a role from a relationship. [PLAN.md](PLAN.md#permissions) has the full permission table.

## 4. Goals

1. Suggest and explain ceremonies for any culture, shaped by what the family says and wants.
2. Make elders contributors, and preserve what they know with their consent.
3. Turn ceremonies into dates, people, preparations and tasks.
4. Coordinate a family across locations and languages.
5. Manage guests, invitations and RSVPs from start to finish.

## 5. Not in the pilot

| Deferred | Why |
| --- | --- |
| Calculated or recommended auspicious dates | Needs a validated Panchang source. The family records the date its own authority gave |
| Automated WhatsApp messages, and delivery or read notifications | The organiser shares each invitation from their own WhatsApp |
| Invitations sent by email | WhatsApp covers the pilot. A link can also be copied and shared any other way |
| Open-ended questions to Wedding Guide | The pilot's AI works through requests for a plan. Chat follows once those work well |
| Budget | Not needed to test the main journey |
| Seating plans, wedding-day schedule view, keepsakes | Later stages of the wedding |
| Recorded voice notes from elders | Valuable, but adds media storage, consent and transcription |
| Vendor marketplace, booking and payments | Not what the product is for |
| Native apps, public social features, livestreaming | Not needed to test the main journey |
| Legal registration guidance; legal, medical or religious rulings by AI | Needs qualified sources |

Collecting contacts by scraping is not planned at any stage.

## 6. Journeys

### Journey A — Create the wedding

1. The organiser signs in and enters the couple's display names, preferred month and year, location, languages and expected attendance. “Not decided” is a valid answer to everything except the names.
2. They may describe the family's traditions: country, state, district, town or ancestral village, religion or community in their own words, and customs they already know. Each side of the family can have its own answers.
3. They invite relatives as coordinators or contributors.

### Journey B — Discover traditions

1. The family says what it wants in its own words, such as “keep it to three days” or “include something from both sides”.
2. AI explores and suggests ceremonies, with the meaning, usual order, variations and reason for each. Where it isn't sure, it leaves an editable placeholder with a question.
3. The family includes, changes, skips or adds ceremonies, fills in placeholders, or asks again with a different request.
4. If it wants, the organiser sends an elder a link. The elder sees one ceremony at a time in their language, and confirms, corrects or adds to it. A relative can also do this during a phone call and record whose words they are.
5. The family decides which version it follows.

### Journey C — Build the calendar

1. The family puts its ceremonies in order, using the sequence it confirmed as a starting point.
2. It adds dates, times and places. A date can be draft or confirmed.
3. For a date chosen on religious advice, it records who gave it and which calendar they used.
4. The product warns about practical clashes, such as two ceremonies at once or a ceremony before the one it depends on. It never says that a date is auspicious or inauspicious.

### Journey D — Organise people and preparations

1. For each ceremony, the family sees suggested roles and materials, and its elders' notes.
2. It confirms who does what, and adds tasks with owners and due dates.
3. Each person sees their own tasks. The family can print a sheet for each ceremony.

### Journey E — Create invitations

1. The organiser adds guests by household, by hand or from a file, and groups them.
2. They choose a design and language, and edit the wording. AI may draft or translate it.
3. They choose which events each group is invited to.
4. They preview the invitation as a guest will see it, and approve it. Changing it afterwards needs a new approval.

### Journey F — Send invitations and collect RSVPs

1. The organiser opens each household's message in their own WhatsApp and sends it themselves. For a guest without WhatsApp, they copy the link and share it another way.
2. A guest opens the link, sees the invitation and replies for the household: who is coming to which event, how many, dietary and access needs, and a note.
3. Guests can change their reply until a date the organiser sets.
4. The family sees totals for each event, who hasn't replied, and can follow up.

## 7. Functional requirements

IDs are stable references for stories, pull requests and tests. Add new ones at the end of a section, and never renumber. Everything here is in the pilot unless marked *later*.

### 7.1 Accounts

- **ACC-1:** Sign up and sign in by email, with password reset.
- **ACC-2:** Profile with a display name, language and time zone.
- **ACC-3:** See and end active sessions.
- **ACC-4:** Delete an account, and understand what happens to shared weddings.
- **ACC-5:** Only invited people can start a wedding during the pilot.

### 7.2 Weddings and members

- **WED-1:** Create, edit, archive and delete a wedding. An account can have several.
- **WED-2:** Support undecided dates, a month and year, a range, or exact dates.
- **WED-3:** Support several locations, languages and time zones.
- **WED-4:** Record tradition context as optional answers, separately for each side of the family, including interfaith and intercultural weddings.
- **WED-5:** Invite, remove and change the role of members, enforced on the server.
- **WED-6:** Transfer the organiser role. An organiser can't leave without doing so.
- **WED-7:** Keep an activity history of important changes, with who made them and when.
- **WED-8:** The organiser confirms that both partners are adults who have agreed to the wedding.

### 7.3 Ceremonies and traditions

- **CER-1:** Suggest ceremonies for any culture, country, religion or mix, from the family's context and request. AI decides which and how many.
- **CER-2:** Show each ceremony's other names, meaning, usual timing, variations and why it may suit the family, with every detail marked as an AI suggestion, to confirm, or confirmed.
- **CER-3:** Include, change, skip, combine and add ceremonies.
- **CER-4:** Where AI is unsure, or a named ceremony isn't recognised, leave an editable placeholder with a question. List open placeholders together.
- **CER-5:** Keep the family's version private to the wedding, and never overwrite confirmed details with new suggestions.
- **CER-6:** Record who told the family each custom, if they agree to be named.
- **CER-7:** Never describe a ceremony as required, or a wedding as incomplete.
- **CER-8:** Work fully without AI: a family can add and describe ceremonies by hand.
- **CER-9:** Ask again with a new request, for the whole wedding or for one ceremony.
- **CER-10:** Report a suggestion that is wrong or hurtful.

### 7.4 Elder review

- **REV-1:** Ask a person to review chosen ceremonies through a link that expires and can be turned off.
- **REV-2:** A reviewer needs no account, and sees nothing except those ceremonies and the names of the couple.
- **REV-3:** For each one they can confirm it, correct it, say “our family does it differently”, or say “I don't know”.
- **REV-4:** Offer the review in English and Hindi, with large text and one ceremony at a time.
- **REV-5:** A member can record a review on someone's behalf, marked as such.
- **REV-6:** Reviews never change the plan by themselves. A member accepts each one, and differing reviews are kept side by side.
- **REV-7:** Offer an elder's review, but never require it.

### 7.5 Calendar

- **CAL-1:** Order ceremonies and set dates, times, places and time zones, as draft or confirmed.
- **CAL-2:** Record dependencies, and warn when the order or times clash.
- **CAL-3:** Record who advised a religious date, the calendar they used and the location it was worked out for.
- **CAL-4:** Never calculate, rank or recommend an auspicious date.
- **CAL-5:** When a confirmed event changes after invitations were sent, say which guests are affected.
- **CAL-6:** *Later:* show Panchang data from a validated, licensed source, for confirmation by the family's authority.

### 7.6 People and preparations

- **PREP-1:** List people with the relationship label the family gives them. A person needs no account.
- **PREP-2:** Show roles as possible until the family confirms them.
- **PREP-3:** Keep a list of materials and preparations for each ceremony, starting from suggestions the family accepted.
- **PREP-4:** Create tasks with owners, due dates and a status of to do, in progress, blocked, done or cancelled.
- **PREP-5:** Suggest tasks from the family's confirmed ceremonies. A member adds the ones they want.
- **PREP-6:** Print a sheet for each ceremony and for the whole plan.
- **PREP-7:** Tell people in the app and by email about tasks and changes that matter to them, in one email an hour at most, with a way to turn it off.

### 7.7 Guests

- **GST-1:** Add households with a name, size, group, language and, if they use WhatsApp, a phone number.
- **GST-2:** Import from a CSV file, with a preview, clear errors and duplicate detection.
- **GST-3:** Limit the list to organisers and coordinators. Contributors see only totals.
- **GST-4:** Record children as a number, without names.
- **GST-5:** Export and delete guest data. Log each export.
- **GST-6:** Erase guests' contact details on a stated date after the wedding.

### 7.8 Invitations

- **INV-1:** Offer a small set of designs with editable wording in English, Hindi or both.
- **INV-2:** Mark AI drafts and translations until a member has reviewed them.
- **INV-3:** Choose which events each group or household is invited to.
- **INV-4:** Require a preview and an approval before sending. Editing withdraws the approval.
- **INV-5:** Give every household its own link.
- **INV-6:** Share to WhatsApp: open the organiser's own WhatsApp with the message and link ready. The organiser sends it, and can mark the household as shared.
- **INV-7:** Copy a household's link, to share it any other way.
- **INV-8:** An invitation is *draft* or *approved*. For each household it is *not shared*, *shared* or *replied*. *Shared* is the organiser's own mark. The app has no delivery or read status, and never suggests one.
- **INV-9:** Ask before sharing again with a household already marked as shared.
- **INV-10:** Mark a household as wanting no more messages, at the guest's request. The app then stops offering to share with it.
- **INV-11:** *Later:* invitations by email, and automated messages through the official WhatsApp Business Platform.

### 7.9 RSVPs

- **RSVP-1:** A guest replies for the household through its link, for each event it is invited to: attending, not attending or maybe, and how many.
- **RSVP-2:** Optional dietary needs, access needs and a note.
- **RSVP-3:** Links are long and random, expire, and can be replaced or turned off.
- **RSVP-4:** The page shows only that household's invitation. It never shows other guests.
- **RSVP-5:** Guests can change a reply until the closing date. The family can enter a reply received by phone.
- **RSVP-6:** Show totals for each event, needs to plan for, and households to follow up.
- **RSVP-7:** The page says who is collecting the details, why, and how to have them removed.

### 7.10 AI

- **AI-1:** AI explores traditions, asks for missing context, suggests tasks, and drafts and translates invitations. Each is a separate, limited job.
- **AI-2:** AI may use its own knowledge and a web search. It never invents a source: a link is shown only if the search really returned it.
- **AI-3:** AI only suggests. It can't change a wedding or send a message.
- **AI-4:** Everything AI writes is labelled and editable.
- **AI-5:** Guests' names, phone numbers, email addresses and replies are never sent to a model.
- **AI-6:** Limit AI requests for each account and wedding, and show how many are left.
- **AI-7:** *Later:* chat with Wedding Guide about the plan and traditions.

## 8. Non-functional requirements

- **NFR-1:** Works on common mobile browsers, including older Android phones on slow connections.
- **NFR-2:** Targets WCAG 2.2 AA.
- **NFR-3:** Every wedding operation is authorised on the server, and weddings are isolated from each other.
- **NFR-4:** Encrypted in transit and at rest.
- **NFR-5:** Sign-in, public links, AI and sending are rate-limited.
- **NFR-6:** Reviewer pages, guest pages and invitations work in English and Hindi. The rest of the pilot is in English.
- **NFR-7:** The design allows other languages, scripts, traditions and countries without changing the data model.
- **NFR-8:** Every screen handles loading, empty, error and retry states.
- **NFR-9:** Logs and error reports hold no personal content.
- **NFR-10:** Backups exist and restoring them has been tested.
- **NFR-11:** People can export and delete their data.

## 9. Success metrics

[PLAN.md](PLAN.md#7-how-we-judge-the-pilot) sets the pilot's targets.

- **Knowledge:** suggestions included, changed, skipped or reported; placeholders filled in; ceremonies an elder looked at.
- **Planning:** time to a plan the family accepts; ceremonies with confirmed people and preparations.
- **Guests:** households invited; replies; replies entered by hand.
- **Trust:** cultural errors reported; privacy incidents; messages sent by mistake.
- **Purpose:** whether relatives say they learned something about their own traditions.

## 10. Constraints

- No tradition is mandatory because the product suggested it.
- District, religion and language are never enough to decide on one sequence of ceremonies. A family can always say “our family does it differently.”
- Gendered duties and sensitive identity are never inferred.
- Gifts, cash or goods expected from one side of the family are never suggested, listed as a requirement or tracked. Giving or demanding dowry is illegal in India, and some ceremonies, such as Tilak, are associated with gifts.
- The product isn't for a marriage involving a minor.
- Local law on personal data applies. A lawyer reviews the privacy notice before families outside the team join.
