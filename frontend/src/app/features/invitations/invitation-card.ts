import { Component, computed, input } from '@angular/core';

import { fullDate, showTime, timeHere } from '../../core/dates';
import type { GuestPage } from '../../core/models';
import { InvitationArt } from './invitation-art';

export type Language = 'en' | 'hi';

const WORDS = {
  en: {
    dear: 'Dear',
    and: '&',
    undecided: 'Date to follow',
    till: 'until',
    map: 'Open in Maps',
    here: 'where you are',
  },
  hi: {
    dear: 'प्रिय',
    and: 'और',
    undecided: 'तिथि बाद में बताई जाएगी',
    till: 'से',
    map: 'नक्शे में देखें',
    here: 'आपके यहाँ',
  },
} as const;

const COLOURS = {
  rose: { frame: 'bg-rose', text: 'text-rose' },
  marigold: { frame: 'bg-marigold', text: 'text-[#8a4600]' },
  leaf: { frame: 'bg-leaf', text: 'text-leaf' },
  ink: { frame: 'bg-ink', text: 'text-ink' },
} as const;

/** The invitation as a household sees it. The preview and the guest's page share it. */
@Component({
  selector: 'app-invitation-card',
  imports: [InvitationArt],
  host: { class: 'block' },
  template: `
    <article class="rounded-hero p-2 shadow-card sm:p-3" [class]="look().frame" [attr.lang]="language()">
      <div class="overflow-hidden rounded-[1.6rem] border-2 border-sunshine bg-ivory">
        <app-invitation-art [design]="page().words.design" [class]="look().text" />
        <div class="flex flex-col items-center gap-5 px-5 pt-4 pb-8 text-center sm:px-10">
          <p class="font-semibold break-words">{{ words().dear }} {{ page().household_name }}</p>
          <h1 class="text-xl break-words sm:text-2xl">{{ heading() }}</h1>
          <p class="text-4xl break-words sm:text-6xl" [class]="look().text">
            <span [class.script]="latin()" [attr.lang]="latin() ? 'en' : null">{{ page().partner_one }}</span>
            <span class="block py-1 text-2xl sm:text-3xl">{{ words().and }}</span>
            <span [class.script]="latin()" [attr.lang]="latin() ? 'en' : null">{{ page().partner_two }}</span>
          </p>
          <p class="max-w-prose break-words whitespace-pre-line">{{ message() }}</p>
          <ul class="w-full max-w-md">
            @for (event of page().events; track event.id) {
              <li class="border-t-2 border-dotted border-marigold py-4">
                <h2 class="break-words">{{ event.title }}</h2>
                <p class="font-semibold">
                  {{ event.date ? fullDate(event.date, locale()) : words().undecided }}
                </p>
                @if (event.start_time) {
                  <p>
                    {{ showTime(event.start_time, locale()) }}
                    @if (event.end_time) {
                      – {{ showTime(event.end_time, locale()) }}
                    }
                  </p>
                  @if (here(event); as time) {
                    <p class="text-sm text-muted">{{ time }} {{ words().here }}</p>
                  }
                }
                @if (event.place || event.address) {
                  <p class="break-words">{{ place(event) }}</p>
                  <a class="link text-sm" [href]="map(event)" target="_blank" rel="noopener noreferrer"
                    >{{ words().map }}<span class="sr-only">: {{ event.title }}</span></a
                  >
                }
              </li>
            }
          </ul>
          @if (page().words.hosts) {
            <p class="font-display font-bold break-words whitespace-pre-line">{{ page().words.hosts }}</p>
          }
        </div>
      </div>
    </article>
  `,
})
export class InvitationCard {
  readonly page = input.required<GuestPage>();
  readonly language = input.required<Language>();
  protected readonly fullDate = fullDate;
  protected readonly showTime = showTime;
  protected readonly look = computed(() => COLOURS[this.page().words.colour]);
  protected readonly words = computed(() => WORDS[this.language()]);
  protected readonly locale = computed(() => (this.language() === 'hi' ? 'hi-IN' : 'en-GB'));
  protected readonly heading = computed(() => this.page().words[`heading_${this.language()}`]);
  protected readonly message = computed(() => this.page().words[`message_${this.language()}`]);
  /** The script face only has Latin letters. */
  protected readonly latin = computed(() =>
    /^[\p{Script=Latin}\p{P}\p{Z}\p{M}]*$/u.test(this.page().partner_one + this.page().partner_two),
  );

  protected place(event: GuestPage['events'][number]): string {
    return [event.place, event.address].filter(Boolean).join(', ');
  }

  protected map(event: GuestPage['events'][number]): string {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(this.place(event))}`;
  }

  protected here(event: GuestPage['events'][number]): string {
    if (!event.date || !event.start_time) return '';
    return timeHere(
      { ...event, starts_at: moment(event.date, event.start_time, event.time_zone) },
      undefined,
      this.locale(),
    );
  }
}

/** Return the moment at which a clock in a time zone shows this date and time. */
export function moment(date: string, time: string, zone: string): string {
  const wanted = Date.parse(`${date}T${time.slice(0, 5)}:00Z`);
  let at = wanted;
  // The second pass settles times near a change of clocks.
  for (let pass = 0; pass < 2; pass++) at += wanted - clock(at, zone);
  return new Date(at).toISOString();
}

function clock(at: number, zone: string): number {
  const shown = new Date(at).toLocaleString('sv-SE', { timeZone: zone });
  return Date.parse(`${shown.replace(' ', 'T')}Z`);
}

/** Return the languages an invitation is written in, starting with the household's. */
export function languagesOf(page: GuestPage): Language[] {
  const { language } = page.words;
  if (language !== 'both') return [language];
  return page.language === 'hi' ? ['hi', 'en'] : ['en', 'hi'];
}
