import { Component, computed, effect, inject, linkedSignal, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { Api } from '../../core/api';
import { Sender } from '../../core/form';
import { load } from '../../core/loaded';
import type { ReviewPage } from '../../core/models';
import { Garland } from '../../shared/garland';
import { Icon } from '../../shared/icon';
import { Sticker } from '../../shared/sticker';
import { Waiting } from '../../shared/waiting';
import type { Language } from '../invitations/invitation-card';
import { publicError } from './public-errors';

type Asked = ReviewPage['ceremonies'][number];
type Given = NonNullable<Asked['answered']>;

const WORDS = {
  en: {
    hello: 'Namaste',
    intro: 'The family would love to hear how your family does things. Say as much or as little as you like.',
    how: 'How was this done in your family?',
    howHint: "Your own words are best. You don't need to write in English.",
    next: 'Next',
    show: 'Show what the family has so far',
    have: 'What the family has so far',
    guess: 'Not confirmed yet',
    question: 'The family is asking',
    right: 'Does this match your family?',
    confirm: 'Yes, this is how we do it',
    correct: 'Something needs correcting',
    different: 'We do it differently',
    unknown: "I don't know",
    note: 'What would you change or add?',
    name: 'The family may write my name beside this custom',
    send: 'Send my answer',
    thanks: 'Thank you. The family has your answer.',
    again: 'Change my answer',
    finished: "That's everything. Thank you for passing this on.",
    privacy: 'Only this family sees your answers. The plan changes only if they decide to change it.',
    empty: 'Nothing is waiting for your answer now.',
    more: 'About privacy',
  },
  hi: {
    hello: 'नमस्ते',
    intro: 'परिवार जानना चाहता है कि आपके यहाँ रस्में कैसे होती हैं। जितना चाहें, उतना बताइए।',
    how: 'आपके परिवार में यह कैसे होता था?',
    howHint: 'अपने शब्दों में लिखिए। अपनी बोली में भी लिख सकते हैं।',
    next: 'आगे',
    show: 'परिवार के पास अब तक क्या है, देखें',
    have: 'परिवार के पास अब तक यह जानकारी है',
    guess: 'अभी पक्का नहीं',
    question: 'परिवार पूछ रहा है',
    right: 'क्या आपके यहाँ भी ऐसा ही होता है?',
    confirm: 'हाँ, हमारे यहाँ ऐसा ही होता है',
    correct: 'कुछ सुधार चाहिए',
    different: 'हमारे यहाँ अलग तरह से होता है',
    unknown: 'मुझे नहीं पता',
    note: 'आप क्या बदलना या जोड़ना चाहेंगे?',
    name: 'परिवार इस रिवाज के साथ मेरा नाम लिख सकता है',
    send: 'मेरा उत्तर भेजें',
    thanks: 'धन्यवाद। आपका उत्तर परिवार को मिल गया।',
    again: 'अपना उत्तर बदलें',
    finished: 'बस इतना ही। यह सब बताने के लिए धन्यवाद।',
    privacy: 'आपके उत्तर केवल यह परिवार देखता है। योजना तभी बदलती है जब परिवार तय करे।',
    empty: 'अभी आपके उत्तर के लिए कुछ नहीं है।',
    more: 'निजता के बारे में',
  },
} as const;
const ANSWERS = ['confirm', 'correct', 'different', 'unknown'] as const;

/** What an elder sees. We ask how their family did it before showing what AI or anyone else wrote. */
@Component({
  selector: 'app-review-page',
  imports: [FormsModule, Garland, Icon, RouterLink, Sticker, Waiting],
  host: { class: 'block min-h-dvh text-lg' },
  template: `
    <app-garland class="h-14 sm:h-16" [loops]="6" />
    <div class="mx-auto max-w-2xl px-4 py-5" [attr.lang]="language()">
      @if (!token) {
        <div class="card stack">
          <h1>This link is incomplete</h1>
          <p>Ask the family to send you the whole link again.</p>
          <p lang="hi">यह लिंक अधूरा है। कृपया परिवार से पूरा लिंक दोबारा माँगें।</p>
        </div>
      } @else if (page.value(); as shown) {
        <div class="stack gap-6">
          <header class="stack gap-2">
            <h1>{{ words().hello }}, {{ shown.reviewer_name }}</h1>
            <p class="font-semibold text-rose">{{ shown.wedding_name }}</p>
            <p>{{ words().intro }}</p>
            <p class="flex gap-2">
              @for (each of codes; track each[0]) {
                <button
                  type="button"
                  class="button button-small"
                  [attr.lang]="each[0]"
                  [attr.aria-pressed]="language() === each[0]"
                  [class.button-main]="language() === each[0]"
                  (click)="language.set(each[0])"
                >
                  {{ each[1] }}
                </button>
              }
            </p>
          </header>
          @for (each of shown.ceremonies; track each.id; let index = $index) {
            <section class="card stack" [attr.aria-labelledby]="each.id">
              <h2 [id]="each.id" class="titled text-2xl" tabindex="-1">
                <app-sticker name="lamp" size="size-9" />
                <span class="min-w-0 break-words">{{ each.name }}</span>
              </h2>
              @if (each.other_names.length) {
                <p class="text-muted">{{ each.other_names.join(', ') }}</p>
              }
              @if (each.answered && open() !== each.id) {
                <p role="status" class="flex items-center gap-2 rounded-2xl bg-leaf-soft p-4 font-semibold">
                  <app-icon name="check" /> {{ words().thanks }}
                </p>
                <button type="button" class="button self-start" (click)="start(each)">
                  {{ words().again }}
                </button>
              } @else if (open() !== each.id) {
                <button type="button" class="button button-main self-start text-lg" (click)="start(each)">
                  {{ words().how }}
                </button>
              } @else {
                <form class="stack" (ngSubmit)="send(each)">
                  <label class="field text-lg">
                    {{ words().how }}
                    <textarea
                      class="input text-lg"
                      rows="5"
                      name="how"
                      maxlength="2000"
                      [(ngModel)]="how"
                    ></textarea>
                    <span class="hint">{{ words().howHint }}</span>
                  </label>
                  @if (!seen()) {
                    <button
                      type="button"
                      class="button button-main self-start text-lg"
                      (click)="seen.set(true)"
                    >
                      {{ words().show }}
                    </button>
                  } @else {
                    <div class="stack gap-3 rounded-2xl bg-ivory p-4">
                      <h3 class="text-lg">{{ words().have }}</h3>
                      @for (detail of each.details; track $index) {
                        <div>
                          @if (detail.state !== 'confirmed') {
                            <span class="badge bg-marigold-soft">{{
                              detail.state === 'to_confirm' ? words().question : words().guess
                            }}</span>
                          }
                          <p class="break-words whitespace-pre-line">{{ detail.question || detail.text }}</p>
                        </div>
                      } @empty {
                        <p>–</p>
                      }
                    </div>
                    <fieldset class="stack gap-2">
                      <legend class="mb-2 font-semibold">{{ words().right }}</legend>
                      @for (option of answers; track option) {
                        <label
                          class="flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl border-2 p-3"
                          [class]="answer() === option ? 'border-primary bg-primary-soft' : 'border-line'"
                        >
                          <input
                            type="radio"
                            name="answer"
                            class="size-6 shrink-0 accent-primary"
                            [value]="option"
                            [checked]="answer() === option"
                            (change)="answer.set(option)"
                          />
                          {{ words()[option] }}
                        </label>
                      }
                    </fieldset>
                    @if (answer() === 'correct' || answer() === 'different') {
                      <label class="field text-lg">
                        {{ words().note }}
                        <textarea
                          class="input text-lg"
                          rows="3"
                          name="note"
                          maxlength="2000"
                          [(ngModel)]="note"
                        ></textarea>
                      </label>
                    }
                    <label class="choice text-lg">
                      <input type="checkbox" name="named" [(ngModel)]="named" /> {{ words().name }}
                    </label>
                    @if (sender.error(); as error) {
                      <p class="problem" role="alert">{{ error }}</p>
                    }
                    <button class="button button-main text-lg" [disabled]="sender.busy() || !answer()">
                      {{ words().send }}
                    </button>
                  }
                </form>
              }
            </section>
          } @empty {
            <p>{{ words().empty }}</p>
          }
          @if (finished()) {
            <p
              role="status"
              class="rounded-card bg-maroon p-6 text-center font-display text-xl font-bold text-white"
            >
              {{ words().finished }}
            </p>
          }
          <p class="text-center text-sm">
            {{ words().privacy }} <a routerLink="/about" class="link">{{ words().more }}</a>
          </p>
        </div>
      } @else {
        <h1 class="sr-only">Your family traditions</h1>
        <app-waiting [on]="page" />
      }
    </div>
  `,
})
export class ReviewPageForElders {
  private readonly api = inject(Api);
  protected readonly token = inject(ActivatedRoute).snapshot.fragment ?? '';
  protected readonly answers = ANSWERS;
  protected readonly codes = [
    ['en', 'English'],
    ['hi', 'हिन्दी'],
  ] as const;
  protected readonly sender = new Sender();
  protected readonly page = load<ReviewPage | undefined>(async () =>
    this.token ? this.api.post<ReviewPage>('/reviews/open', { token: this.token }) : undefined,
  );
  private readonly asked = computed(() => this.page.value()?.language ?? 'en');
  protected readonly language = linkedSignal<Language>(() => this.asked());
  protected readonly words = computed(() => WORDS[this.language()]);
  protected readonly finished = computed(() => {
    const all = this.page.value()?.ceremonies ?? [];
    return all.length > 0 && all.every((each) => each.answered);
  });
  protected readonly open = signal('');
  protected readonly seen = signal(false);
  protected readonly how = signal('');
  protected readonly note = signal('');
  protected readonly answer = signal<Given['answer'] | ''>('');
  protected readonly named = signal(false);

  constructor() {
    effect(() => {
      document.documentElement.lang = this.language();
    });
  }

  protected start(each: Asked): void {
    this.how.set(each.answered?.how_done ?? '');
    this.note.set(each.answered?.note ?? '');
    this.answer.set(each.answered?.answer ?? '');
    this.named.set(each.answered?.may_name ?? false);
    this.seen.set(!!each.answered);
    this.sender.error.set('');
    this.open.set(each.id);
  }

  protected async send(each: Asked): Promise<void> {
    const answer = this.answer();
    if (!answer) return;
    const given: Given = { answer, how_done: this.how(), note: this.note(), may_name: this.named() };
    const worked = await this.sender.run(async () => {
      try {
        await this.api.post('/reviews/answer', { token: this.token, ceremony_id: each.id, ...given });
      } catch (error) {
        throw new Error(publicError(error, this.language()), { cause: error });
      }
    });
    if (!worked) return;
    this.page.value.update(
      (page) =>
        page && {
          ...page,
          ceremonies: page.ceremonies.map((one) => (one.id === each.id ? { ...one, answered: given } : one)),
        },
    );
    this.open.set('');
    document.getElementById(each.id)?.focus();
  }
}
