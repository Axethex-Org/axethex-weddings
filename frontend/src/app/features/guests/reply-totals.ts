import { Component, input } from '@angular/core';

import { showDate } from '../../core/dates';
import type { Totals } from '../../core/models';

/** How many people are coming to each event. */
@Component({
  selector: 'app-reply-totals',
  template: `
    <section class="stack" aria-labelledby="totals">
      <h2 id="totals" class="text-2xl">Replies</h2>
      <p>
        {{ totals().replied }} of {{ totals().households }}
        {{ totals().households === 1 ? 'household has' : 'households have' }} replied.
        @if (totals().with_dietary) {
          {{ totals().with_dietary }} told you about food needs.
        }
        @if (totals().with_access_needs) {
          {{ totals().with_access_needs }} asked for help to attend.
        }
      </p>
      <ul class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        @for (each of totals().events; track each.event_id) {
          <li class="card flex items-center gap-4 p-4 sm:p-5">
            <p class="shrink-0 text-center">
              <strong class="block font-display text-4xl font-black text-rose">{{ each.attending }}</strong>
              <span class="text-sm">coming</span>
            </p>
            <div class="min-w-0 flex-1">
              <h3 class="break-words">{{ each.title }}</h3>
              <p class="text-sm text-muted">{{ each.date ? showDate(each.date) : 'No date yet' }}</p>
              <div class="my-2 flex h-2.5 overflow-hidden rounded-full bg-line" aria-hidden="true">
                <span class="bg-leaf" [style.flex-grow]="each.yes"></span>
                <span class="bg-marigold" [style.flex-grow]="each.maybe"></span>
                <span class="bg-control" [style.flex-grow]="each.no"></span>
                <span [style.flex-grow]="each.waiting || (each.invited ? 0 : 1)"></span>
              </div>
              <p class="text-sm">
                {{ each.yes }} yes · {{ each.maybe }} not sure · {{ each.no }} no · {{ each.waiting }} waiting
              </p>
            </div>
          </li>
        } @empty {
          <li class="text-muted">Totals show up here once the calendar has events.</li>
        }
      </ul>
    </section>
  `,
})
export class ReplyTotals {
  readonly totals = input.required<Totals>();
  protected readonly showDate = showDate;
}
