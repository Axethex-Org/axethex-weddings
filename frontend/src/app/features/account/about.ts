import { Component } from '@angular/core';

/** What the pilot can't do, and what happens to people's details. */
@Component({
  selector: 'app-about',
  template: `
    <article class="card stack mx-auto max-w-3xl gap-5">
      <h1>About this pilot</h1>
      <p>AxeThex Weddings is new, and we're testing it with a few families.</p>
      <section class="stack gap-2">
        <h2>Suggestions about traditions</h2>
        <ul class="list-disc space-y-1 pl-5">
          <li>They come from AI, which can be wrong. Your family knows its own customs best.</li>
          <li>We don't work out auspicious dates. Write down what your own authority advises.</li>
          <li>We're not a religious, legal or medical authority.</li>
        </ul>
      </section>
      <section class="stack gap-2">
        <h2>Sharing invitations</h2>
        <ul class="list-disc space-y-1 pl-5">
          <li>You send each invitation from your own WhatsApp. We can't tell whether it arrived.</li>
          <li>Anyone who has a household's link can open its invitation and reply.</li>
        </ul>
      </section>
      <section class="stack gap-2">
        <h2>Your details</h2>
        <ul class="list-disc space-y-1 pl-5">
          <li>Only the people you add can see your wedding. Only coordinators can see the guests.</li>
          <li>
            When you ask for suggestions, AI reads what you wrote about your traditions, your ceremonies and
            your request. It never gets your guest list, phone numbers or replies.
          </li>
          <li>
            If you allow a web search, a search service also gets the place, the tradition and the names of
            the ceremonies.
          </li>
          <li>
            Guests' details and replies are erased 90 days after the last event. We tell the organiser two
            weeks before.
          </li>
          <li>A wedding you delete is erased for good after 30 days.</li>
          <li>You can download what we keep about you, or delete your account, on your profile page.</li>
        </ul>
      </section>
    </article>
  `,
})
export class About {}
