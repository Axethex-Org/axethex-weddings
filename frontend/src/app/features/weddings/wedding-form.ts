import { Component, computed, input, linkedSignal, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import type { Sender } from '../../core/form';
import type { WeddingDetails } from '../../core/models';

const KINDS: readonly (readonly [WeddingDetails['date_kind'], string])[] = [
  ['undecided', 'Not decided'],
  ['month', 'A month'],
  ['exact', 'One day'],
  ['range', 'Several days'],
];

export const NEW_WEDDING: WeddingDetails = {
  partner_one: '',
  partner_two: '',
  date_kind: 'undecided',
  month: null,
  start_date: null,
  end_date: null,
  locations: [],
  languages: [],
  time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata',
  expected_guests: null,
  status: 'planning',
};

/** Split words that someone separated with commas. */
export function listed(words: string): string[] {
  return words
    .split(/[,\n]/)
    .map((each) => each.trim())
    .filter(Boolean);
}

/** A wedding's details. Only the names are needed. */
@Component({
  selector: 'app-wedding-form',
  imports: [FormsModule],
  template: `
    <form class="stack gap-5" (ngSubmit)="send()">
      <div class="grid gap-4 sm:grid-cols-2">
        <label class="field">
          One partner's name
          <input class="input" name="one" maxlength="120" [(ngModel)]="one" autocomplete="off" />
        </label>
        <label class="field">
          The other partner's name
          <input class="input" name="two" maxlength="120" [(ngModel)]="two" autocomplete="off" />
        </label>
      </div>
      <fieldset class="stack gap-3">
        <legend class="mb-2 text-sm font-semibold">When is it?</legend>
        <div class="flex flex-wrap gap-2">
          @for (each of kinds; track each[0]) {
            <label
              class="button button-small has-checked:border-primary has-checked:bg-primary-soft has-focus-visible:outline-3 has-focus-visible:outline-primary"
            >
              <input type="radio" class="sr-only" name="kind" [value]="each[0]" [(ngModel)]="kind" />
              {{ each[1] }}
            </label>
          }
        </div>
        @switch (kind()) {
          @case ('month') {
            <label class="field max-w-xs"
              >Month <input class="input" type="month" name="month" [(ngModel)]="month"
            /></label>
          }
          @case ('exact') {
            <label class="field max-w-xs"
              >Date <input class="input" type="date" name="start" [(ngModel)]="start"
            /></label>
          }
          @case ('range') {
            <div class="grid max-w-lg gap-4 sm:grid-cols-2">
              <label class="field"
                >First day <input class="input" type="date" name="start" [(ngModel)]="start"
              /></label>
              <label class="field"
                >Last day <input class="input" type="date" name="end" [min]="start()" [(ngModel)]="end"
              /></label>
            </div>
          }
        }
      </fieldset>
      <div class="grid gap-4 sm:grid-cols-2">
        <label class="field">
          Where
          <input class="input" name="where" [(ngModel)]="where" placeholder="Not decided" />
          <span class="hint">Separate several places with commas.</span>
        </label>
        <label class="field">
          Languages your family uses
          <input class="input" name="languages" [(ngModel)]="languages" />
        </label>
        <label class="field">
          About how many guests
          <input class="input" type="number" min="0" max="20000" name="guests" [(ngModel)]="guests" />
        </label>
        <label class="field">
          Time zone
          <select class="input" name="zone" [(ngModel)]="zone">
            @for (each of zones; track each) {
              <option [value]="each">{{ each.replaceAll('_', ' ') }}</option>
            }
          </select>
        </label>
      </div>
      @if (isNew()) {
        <label class="choice rounded-xl bg-rose-soft p-4">
          <input type="checkbox" name="adults" [(ngModel)]="adults" />
          Both partners are adults, and both have agreed to this wedding.
        </label>
      }
      @if (problem() || sender().error(); as error) {
        <p class="problem" role="alert">{{ error }}</p>
      }
      <div class="row">
        <button class="button button-main" [disabled]="sender().busy()">{{ action() }}</button>
        <ng-content />
      </div>
    </form>
  `,
})
export class WeddingForm {
  readonly wedding = input.required<WeddingDetails>();
  readonly sender = input.required<Sender>();
  readonly action = input.required<string>();
  readonly isNew = input(false);
  readonly saved = output<WeddingDetails>();
  protected readonly kinds = KINDS;
  protected readonly zones = [
    ...new Set([...Intl.supportedValuesOf('timeZone'), 'Asia/Kolkata', 'UTC']),
  ].sort();
  protected readonly problem = signal('');
  protected readonly one = linkedSignal(() => this.wedding().partner_one);
  protected readonly two = linkedSignal(() => this.wedding().partner_two);
  protected readonly kind = linkedSignal(() => this.wedding().date_kind);
  protected readonly month = linkedSignal(() => this.wedding().month ?? '');
  protected readonly start = linkedSignal(() => this.wedding().start_date ?? '');
  protected readonly end = linkedSignal(() => this.wedding().end_date ?? '');
  protected readonly where = linkedSignal(() => this.wedding().locations.join(', '));
  protected readonly languages = linkedSignal(() => this.wedding().languages.join(', '));
  protected readonly guests = linkedSignal(() => this.wedding().expected_guests ?? null);
  protected readonly zone = linkedSignal(() => this.wedding().time_zone);
  protected readonly adults = signal(false);
  private readonly details = computed<WeddingDetails>(() => ({
    partner_one: this.one().trim(),
    partner_two: this.two().trim(),
    date_kind: this.kind(),
    month: this.month() || null,
    start_date: this.start() || null,
    end_date: this.end() || null,
    locations: listed(this.where()),
    languages: listed(this.languages()),
    expected_guests: this.guests(),
    time_zone: this.zone(),
    status: this.wedding().status,
  }));

  protected send(): void {
    const details = this.details();
    this.problem.set(this.check(details));
    if (!this.problem()) this.saved.emit(details);
  }

  private check(details: WeddingDetails): string {
    if (!details.partner_one || !details.partner_two) return "Add both partners' names.";
    if (details.date_kind === 'month' && !details.month) return 'Choose a month, or “Not decided”.';
    if (details.date_kind === 'exact' && !details.start_date) return 'Choose a date, or “Not decided”.';
    if (details.date_kind === 'range' && !(details.start_date && details.end_date)) {
      return 'Choose the first and last day, or “Not decided”.';
    }
    if (this.isNew() && !this.adults()) return 'Confirm that both partners are adults who have agreed.';
    return '';
  }
}
