# Privacy Notice — Draft for Legal Review

> **This is not a published notice, and it isn't legal advice.** It describes what the product does today, so that a lawyer has accurate facts to work from.

## 1. What we keep

| What | Why | Who can see it |
| --- | --- | --- |
| Email address and password | To sign members in. Supabase holds these, and we never see the password | Nobody in the wedding |
| Name, language and time zone | To show who is who, and times correctly | Members of the same wedding see the name |
| The type of browser used to sign in | So members can recognise and end a session | That member |
| The email address of someone invited to be a member | To send the invitation | The organiser |
| The couple's names, places, dates and plan | To plan the wedding | Members |
| What each side writes about its traditions, if it chooses to | To suggest ceremonies that fit | Members |
| Names of people with a role in a ceremony | To organise it | Members |
| An elder's answers, and their name | So the family can learn from them. The name is shown with their words only if they agree | Members |
| Each household's name, size, language and phone number | To invite them | The organiser and coordinators |
| Replies, including food and access needs and a note | To know who is coming and what they need | The organiser and coordinators. Contributors see totals |
| When someone marked an invitation as shared | To know who is left. It doesn't show delivery | The organiser and coordinators |
| AI requests and drafts, with the model, tokens and cost | To show suggestions and limit spending | Whoever asked; the usage, the team that runs the service |
| Feedback | To improve the pilot | The team that runs the service |

We use no advertising and no analytics, and we don't collect anyone's location.

## 2. How AI uses it

- AI runs only when a member asks.
- It reads what the family wrote about its traditions, its ceremonies, its request and, for an invitation, the couple's names and events. It never reads guests, phone numbers or replies.
- That text goes to a model provider through OpenRouter. We ask for providers that keep nothing and don't train on it.
- If the family allows a web search, the places, traditions and ceremony names also go to a search engine, which may keep them.

## 3. How long we keep it

| What | When it goes |
| --- | --- |
| Guests and replies | 90 days after the last event. The organiser is told 14 days before. Sooner if someone deletes them |
| Guests of a wedding that never gets a date | **To decide.** Today, only when someone deletes them |
| A deleted wedding | It disappears at once, and is erased after 30 days |
| A deleted account | The sign-in goes at once, and the name becomes "Former member". What they added stays with the family |
| The email address of someone invited as a member | Within a day of the invitation being used, turned off or running out |
| Feedback | **To decide.** Today it is kept |
| Backups | 14 days, once they are turned on |
| Server logs and error reports | **To decide.** Depends on the plans chosen |

The timed rows depend on a [daily job](runbooks/RUNNING.md#regular-jobs).

## 4. Who processes it

| Company | What for |
| --- | --- |
| Supabase | Sign-in and the database |
| Vercel | Running the app, in Singapore |
| OpenRouter, and the model provider it chooses | AI suggestions |
| Exa, a search engine that OpenRouter uses | Web search, if allowed |
| Resend, if it's chosen | Emails to members |
| GitHub | Keeping nightly backups that it can't open |
| Sentry | Error reports, without personal content |

WhatsApp isn't our processor. A member's own WhatsApp opens with the household's number and message, and the member decides whether to send it.

## 5. Questions for the lawyer

1. Which laws apply, with families in India and elsewhere, and storage in Singapore? When do India's data protection rules apply to us?
2. Guests never agreed to anything before the family added them. Who is responsible for their details: the family, us or both?
3. Is the short notice on a guest's page enough?
4. Traditions, food and access needs can reveal religion or health. Do we need separate consent?
5. Is 90 days right, and what should happen when a wedding has no date?
6. What must we say before text goes to an AI provider in another country?
7. May an adult reply for children in the household?
8. What must we do, and how quickly, after a data breach?
