import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Api } from '../../core/api';
import { showDate, weddingDates } from '../../core/dates';
import type { Overview } from '../../core/models';
import { Icon } from '../../shared/icon';
import { Ring } from '../../shared/ring';
import { Sticker } from '../../shared/sticker';
import { Waiting } from '../../shared/waiting';
import { Activity } from './activity';
import { WeddingStore } from './wedding-store';

/** What's next, how far along everything is, and what needs you. */
@Component({
  selector: 'app-overview',
  imports: [Activity, Icon, Ring, RouterLink, Sticker, Waiting],
  template: `
    @if (overview.value(); as page) {
      <div class="stack gap-5">
        <h1 class="sr-only">{{ page.wedding.partner_one }} & {{ page.wedding.partner_two }}</h1>
        @if (page.new_here) {
          <p class="rounded-card bg-leaf-soft p-5">
            <strong>Welcome to the family's plan.</strong> Have a look around. Your tasks show up here.
          </p>
        }
        <div class="grid gap-5 lg:grid-cols-[1fr_1.4fr]">
          <section class="doorway bg-rose px-6 pt-10 pb-7 text-center text-white" aria-label="Countdown">
            @if (page.days_to_go !== null) {
              <p class="font-display text-7xl leading-none font-black text-sunshine tabular-nums">
                {{ page.days_to_go }}
              </p>
              <p class="mt-1 font-display text-xl font-extrabold">
                {{ page.days_to_go === 1 ? 'day to go' : 'days to go' }}
              </p>
              <p class="mt-2">{{ page.first_day ? showDate(page.first_day) : '' }}</p>
            } @else {
              <app-sticker name="rings" size="size-16" />
              <p class="mt-2 font-display text-2xl font-black">{{ dates(page.wedding) }}</p>
              <p class="mt-1">Take your time. You can plan before you choose a day.</p>
            }
            @if (store.plans()) {
              <a routerLink="edit" class="link link-light mt-4 inline-block text-sm">Change the details</a>
            }
          </section>
          <section class="card stack justify-center gap-3 bg-marigold-soft">
            <p class="script text-2xl text-rose">Next step</p>
            <h2 class="text-2xl sm:text-3xl">{{ page.next_step.text }}</h2>
            <a [routerLink]="page.next_step.page" class="button button-main self-start">Let's do it</a>
          </section>
        </div>
        <section aria-label="Progress" class="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
          <a routerLink="traditions" class="card card-link flex flex-col items-center gap-2 text-center">
            <app-sticker name="lamp" size="size-12" />
            <span class="font-display text-3xl font-black">{{ page.progress.ceremonies }}</span>
            <span>{{ page.progress.ceremonies === 1 ? 'ceremony' : 'ceremonies' }}</span>
          </a>
          <a routerLink="traditions" class="card card-link flex flex-col items-center gap-2 text-center">
            <app-sticker name="question" size="size-12" />
            <span class="font-display text-3xl font-black">{{ page.progress.questions }}</span>
            <span>{{ page.progress.questions === 1 ? 'question to ask' : 'questions to ask' }}</span>
          </a>
          <a routerLink="preparations" class="card card-link flex flex-col items-center gap-2 text-center">
            <app-ring
              [part]="page.progress.tasks_done"
              [whole]="page.progress.tasks"
              colour="var(--color-leaf)"
            />
            <span>tasks done</span>
          </a>
          <a routerLink="guests" class="card card-link flex flex-col items-center gap-2 text-center">
            <app-ring
              [part]="page.progress.replies"
              [whole]="page.progress.households"
              colour="var(--color-rose)"
            />
            <span>households replied</span>
          </a>
        </section>
        <div class="grid items-start gap-5 lg:grid-cols-2">
          <section class="card stack">
            <h2 class="titled"><app-sticker name="calendar" /> Coming up</h2>
            <ul class="stack gap-3">
              @for (event of page.next_events; track $index) {
                <li class="flex items-center gap-4 rounded-2xl bg-ivory p-3">
                  <span
                    class="flex size-14 shrink-0 flex-col items-center justify-center rounded-2xl bg-rose font-display leading-tight font-black text-white"
                  >
                    <span class="text-xl">{{ event.date.slice(8) }}</span>
                    <span class="text-xs uppercase">{{ month(event.date) }}</span>
                  </span>
                  <span class="min-w-0">
                    <strong class="block break-words">{{ event.title }}</strong>
                    <span class="text-sm text-muted">
                      {{ event.place || 'Place to be decided' }}{{ event.confirmed ? '' : ' · draft' }}
                    </span>
                  </span>
                </li>
              } @empty {
                <li class="text-muted">Nothing has a date yet.</li>
              }
            </ul>
            <a routerLink="calendar" class="link text-sm">Open the calendar</a>
          </section>
          <section class="card stack">
            <h2 class="titled"><app-sticker name="tasks" /> Your tasks</h2>
            <ul class="stack gap-2">
              @for (each of page.needs_you; track $index) {
                <li>
                  <a
                    [routerLink]="each.page"
                    class="flex items-center justify-between gap-2 rounded-2xl bg-ivory p-3 font-semibold hover:bg-marigold-soft"
                    >{{ each.text }} <app-icon name="back" class="rotate-180"
                  /></a>
                </li>
              } @empty {
                <li class="text-muted">Nothing is waiting for you.</li>
              }
            </ul>
          </section>
        </div>
        <app-activity [few]="5" />
      </div>
    } @else {
      <app-waiting [on]="overview" />
    }
  `,
})
export class OverviewPage {
  private readonly api = inject(Api);
  protected readonly store = inject(WeddingStore);
  protected readonly showDate = showDate;
  protected readonly dates = weddingDates;
  protected readonly overview = this.store.live(() => this.api.get<Overview>(`${this.store.path}/overview`));

  protected month(date: string): string {
    return showDate(date, false).split(' ')[2] ?? '';
  }
}
