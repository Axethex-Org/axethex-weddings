import { Component, computed, effect, inject, linkedSignal, signal, viewChild } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { Api } from '../../core/api';
import { fullDate } from '../../core/dates';
import { Sender } from '../../core/form';
import { load } from '../../core/loaded';
import type { GuestPage } from '../../core/models';
import { Garland } from '../../shared/garland';
import { Waiting } from '../../shared/waiting';
import { ReplyFields } from '../guests/reply-fields';
import { InvitationCard, type Language, languagesOf } from '../invitations/invitation-card';
import { publicError } from './public-errors';

const WORDS = {
  en: {
    reply: 'Will you be there?',
    by: 'Please reply by',
    send: 'Send reply',
    change: 'Change our reply',
    thanks: 'Thank you! We have your reply.',
    later: 'You can come back to this link and change it.',
    closed: 'Replies have closed. If something has changed, please call the family.',
    choose: 'Choose an answer for at least one event.',
    yes: 'coming',
    no: 'Not coming',
    maybe: 'Not sure yet',
    privacy:
      "This family uses your answers to plan the wedding, and only the relatives who organise it see them. Ask the family to change or remove them. They're erased 90 days after the last event. Please keep this link to yourselves.",
    more: 'About privacy',
  },
  hi: {
    reply: 'क्या आप आ रहे हैं?',
    by: 'कृपया इस तारीख तक उत्तर दें:',
    send: 'उत्तर भेजें',
    change: 'अपना उत्तर बदलें',
    thanks: 'धन्यवाद! आपका उत्तर मिल गया।',
    later: 'आप इसी लिंक पर लौटकर इसे बदल सकते हैं।',
    closed: 'उत्तर देने का समय समाप्त हो गया है। कुछ बदला हो तो कृपया परिवार को फ़ोन करें।',
    choose: 'कम से कम एक कार्यक्रम के लिए उत्तर चुनें।',
    yes: 'लोग आ रहे हैं',
    no: 'नहीं आ रहे',
    maybe: 'अभी पक्का नहीं',
    privacy:
      'यह परिवार आपके उत्तर विवाह की तैयारी के लिए रखता है, और केवल आयोजन करने वाले सदस्य इन्हें देखते हैं। इन्हें बदलवाने या हटवाने के लिए परिवार से कहें। आखिरी कार्यक्रम के 90 दिन बाद ये मिटा दिए जाते हैं। कृपया यह लिंक अपने तक रखें।',
    more: 'निजता के बारे में',
  },
} as const;
const NAMES = { en: 'English', hi: 'हिन्दी' } as const;

/** A household's invitation and reply. It needs no account, and its secret stays after the #. */
@Component({
  selector: 'app-guest-page',
  imports: [Garland, InvitationCard, ReplyFields, RouterLink, Waiting],
  host: { class: 'block min-h-dvh bg-rose-soft' },
  template: `
    <div class="mx-auto max-w-2xl px-3 py-5 sm:py-8" [attr.lang]="language()">
      @if (!token) {
        <div class="card stack">
          <h1>This link is incomplete</h1>
          <p>Ask the family to send you the whole link again.</p>
          <p lang="hi">यह लिंक अधूरा है। कृपया परिवार से पूरा लिंक दोबारा माँगें।</p>
        </div>
      } @else if (page.value(); as shown) {
        <div class="stack gap-5">
          @if (languages().length > 1) {
            <div class="flex justify-end gap-2" role="group" aria-label="Language / भाषा">
              @for (each of languages(); track each) {
                <button
                  type="button"
                  class="button button-small"
                  [attr.lang]="each"
                  [attr.aria-pressed]="language() === each"
                  [class.button-main]="language() === each"
                  (click)="language.set(each)"
                >
                  {{ names[each] }}
                </button>
              }
            </div>
          }
          <app-invitation-card [page]="shown" [language]="language()" />
          <section class="card stack" aria-labelledby="reply">
            <h2 id="reply" class="text-2xl" tabindex="-1">{{ words().reply }}</h2>
            @if (shown.reply && !changing()) {
              <div role="status" class="rounded-2xl bg-leaf-soft p-4">
                <p class="font-semibold">{{ words().thanks }}</p>
                @if (shown.can_reply) {
                  <p class="text-sm">{{ words().later }}</p>
                }
              </div>
              <ul class="stack gap-2">
                @for (event of shown.events; track event.id) {
                  @if (said(shown, event.id); as text) {
                    <li class="flex justify-between gap-3">
                      <span class="break-words">{{ event.title }}</span><strong class="text-right">{{
                        text
                      }}</strong>
                    </li>
                  }
                }
              </ul>
              @if (shown.can_reply) {
                <button type="button" class="button self-start" (click)="changing.set(true)">
                  {{ words().change }}
                </button>
              } @else {
                <p>{{ words().closed }}</p>
              }
            } @else if (!shown.can_reply) {
              <p>{{ words().closed }}</p>
            } @else {
              @if (shown.words.reply_by; as day) {
                <p>
                  {{ words().by }}
                  <strong>{{ fullDate(day, language() === 'hi' ? 'hi-IN' : 'en-GB') }}</strong>
                </p>
              }
              <form class="stack" (submit)="$event.preventDefault(); send()">
                <app-reply-fields
                  [events]="shown.events"
                  [size]="shown.household_size"
                  [reply]="shown.reply"
                  [language]="language()"
                />
                @if (sender.error(); as error) {
                  <p class="problem" role="alert">{{ error }}</p>
                }
                <button class="button button-main text-lg" [disabled]="sender.busy()">
                  {{ words().send }}
                </button>
              </form>
            }
          </section>
          <p class="px-2 text-center text-sm">
            {{ words().privacy }} <a routerLink="/about" class="link">{{ words().more }}</a>
          </p>
        </div>
      } @else {
        <app-garland class="mb-4 h-14" [loops]="5" />
        <h1 class="sr-only">Your invitation</h1>
        <app-waiting [on]="page" />
      }
    </div>
  `,
})
export class GuestInvitation {
  private readonly api = inject(Api);
  protected readonly token = inject(ActivatedRoute).snapshot.fragment ?? '';
  private readonly fields = viewChild(ReplyFields);
  protected readonly fullDate = fullDate;
  protected readonly names = NAMES;
  protected readonly sender = new Sender();
  protected readonly changing = signal(false);
  protected readonly page = load<GuestPage | undefined>(async () =>
    this.token ? this.api.post<GuestPage>('/rsvp/open', { token: this.token }) : undefined,
  );
  protected readonly languages = computed((): Language[] => {
    const page = this.page.value();
    return page ? languagesOf(page) : ['en'];
  });
  protected readonly language = linkedSignal<Language[], Language>({
    source: this.languages,
    // A reply mustn't switch the page back from the language they chose.
    computation: (all, before) =>
      before && this.page.value()?.reply && all.includes(before.value) ? before.value : (all[0] ?? 'en'),
  });
  protected readonly words = computed(() => WORDS[this.language()]);

  constructor() {
    effect(() => {
      document.documentElement.lang = this.language();
    });
  }

  protected said(page: GuestPage, id: string): string {
    const answer = page.reply?.answers.find((each) => each.event_id === id);
    if (!answer) return '';
    return answer.answer === 'yes' ? `${answer.attending} ${this.words().yes}` : this.words()[answer.answer];
  }

  protected async send(): Promise<void> {
    const given = this.fields()?.given();
    if (!given) {
      this.sender.error.set(this.words().choose);
      return;
    }
    const worked = await this.sender.run(async () => {
      try {
        this.page.value.set(await this.api.post<GuestPage>('/rsvp/reply', { token: this.token, ...given }));
      } catch (error) {
        throw new Error(publicError(error, this.language()), { cause: error });
      }
    });
    if (worked) {
      this.changing.set(false);
      document.getElementById('reply')?.focus();
    }
  }
}
