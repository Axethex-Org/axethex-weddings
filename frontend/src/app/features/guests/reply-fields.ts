import { Component, computed, input, linkedSignal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import type { Answer, Reply } from '../../core/models';
import type { Language } from '../invitations/invitation-card';

const WORDS = {
  en: {
    yes: 'Yes',
    no: 'No',
    maybe: 'Not sure yet',
    many: 'How many of you?',
    dietary: 'Food needs',
    dietaryHint: 'For example: vegetarian, or a nut allergy',
    access: 'Anything that would make it easier to attend',
    accessHint: 'For example: a seat near the front, or step-free access',
    note: 'A message for the family',
    optional: 'optional',
  },
  hi: {
    yes: 'हाँ',
    no: 'नहीं',
    maybe: 'अभी पक्का नहीं',
    many: 'आप कितने लोग आएँगे?',
    dietary: 'खाने से जुड़ी ज़रूरतें',
    dietaryHint: 'जैसे: शाकाहारी, या मेवों से एलर्जी',
    access: 'आने में सुविधा के लिए कुछ चाहिए?',
    accessHint: 'जैसे: आगे की सीट, या बिना सीढ़ी का रास्ता',
    note: 'परिवार के लिए संदेश',
    optional: 'वैकल्पिक',
  },
} as const;
const SAID = ['yes', 'no', 'maybe'] as const;

interface Asked {
  readonly id: string;
  readonly title: string;
}

/** The questions of a reply. Guests use them, and so does the family for replies by phone. */
@Component({
  selector: 'app-reply-fields',
  imports: [FormsModule],
  host: { class: 'stack gap-5' },
  template: `
    @for (event of events(); track event.id) {
      <fieldset class="rounded-2xl bg-ivory p-4">
        <legend class="float-left mb-3 font-display text-lg font-extrabold">{{ event.title }}</legend>
        <div class="clear-both flex flex-wrap gap-2">
          @for (each of said; track each) {
            <label
              class="button cursor-pointer has-focus-visible:outline-3 has-focus-visible:outline-primary"
              [class.button-main]="answers()[event.id]?.answer === each"
            >
              <input
                type="radio"
                class="sr-only"
                [name]="'answer-' + event.id"
                [checked]="answers()[event.id]?.answer === each"
                (change)="say(event.id, each)"
              />
              {{ words()[each] }}
            </label>
          }
        </div>
        @if (answers()[event.id]?.answer === 'yes') {
          <label class="field mt-3">
            {{ words().many }}
            <select
              class="input max-w-28"
              [name]="'many-' + event.id"
              [ngModel]="answers()[event.id]?.attending"
              (ngModelChange)="bring(event.id, +$event)"
            >
              @for (n of sizes(); track n) {
                <option [ngValue]="n">{{ n }}</option>
              }
            </select>
          </label>
        }
      </fieldset>
    }
    <label class="field">
      {{ words().dietary }} ({{ words().optional }})
      <input
        class="input"
        name="dietary"
        maxlength="2000"
        [placeholder]="words().dietaryHint"
        [(ngModel)]="dietary"
      />
    </label>
    <label class="field">
      {{ words().access }} ({{ words().optional }})
      <input
        class="input"
        name="access"
        maxlength="2000"
        [placeholder]="words().accessHint"
        [(ngModel)]="access"
      />
    </label>
    <label class="field">
      {{ words().note }} ({{ words().optional }})
      <textarea class="input" rows="3" name="note" maxlength="2000" [(ngModel)]="note"></textarea>
    </label>
  `,
})
export class ReplyFields {
  readonly events = input.required<readonly Asked[]>();
  readonly size = input.required<number>();
  readonly reply = input<Reply | null>(null);
  readonly language = input<Language>('en');
  protected readonly said = SAID;
  protected readonly words = computed(() => WORDS[this.language()]);
  protected readonly sizes = computed(() =>
    Array.from({ length: Math.max(1, this.size()) }, (_, n) => n + 1),
  );
  protected readonly answers = linkedSignal<Record<string, Answer | undefined>>(() =>
    Object.fromEntries((this.reply()?.answers ?? []).map((each) => [each.event_id, each])),
  );
  protected readonly dietary = linkedSignal(() => this.reply()?.dietary ?? '');
  protected readonly access = linkedSignal(() => this.reply()?.access_needs ?? '');
  protected readonly note = linkedSignal(() => this.reply()?.note ?? '');

  protected say(id: string, answer: Answer['answer']): void {
    const attending = answer === 'yes' ? this.answers()[id]?.attending || Math.max(1, this.size()) : 0;
    this.answers.update((all) => ({ ...all, [id]: { event_id: id, answer, attending } }));
  }

  protected bring(id: string, attending: number): void {
    this.answers.update((all) => ({ ...all, [id]: { event_id: id, answer: 'yes', attending } }));
  }

  /** What was answered, or nothing if no event has an answer yet. */
  given(): { answers: Answer[]; dietary: string; access_needs: string; note: string } | null {
    const answers = this.events()
      .map((event) => this.answers()[event.id])
      .filter((each) => each !== undefined);
    if (!answers.length) return null;
    return { answers, dietary: this.dietary(), access_needs: this.access(), note: this.note() };
  }
}
