import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { Api } from '../../core/api';
import { dayOf } from '../../core/dates';
import { Sender } from '../../core/form';
import type { Ceremony, DetailKind, Review } from '../../core/models';
import { Notices } from '../../core/notices';
import { Sticker } from '../../shared/sticker';
import { WeddingStore } from '../wedding/wedding-store';
import { ANSWER_NAMES, KINDS, KIND_NAMES } from './kinds';

/** What an elder said. It changes nothing until a coordinator accepts it. */
@Component({
  selector: 'app-review-row',
  imports: [FormsModule, Sticker],
  host: { class: 'block' },
  template: `
    <section class="stack gap-3 rounded-xl border-2 border-dashed border-rose bg-rose-soft/50 p-4">
      <p class="titled font-display font-extrabold">
        <app-sticker name="elder" size="size-8" /> {{ review().reviewer_name }}:
        {{ answers[review().answer] }}
      </p>
      @if (review().how_done) {
        <blockquote class="border-l-4 border-rose pl-3 break-words whitespace-pre-line">
          {{ review().how_done }}
        </blockquote>
      }
      @if (review().note) {
        <p class="break-words whitespace-pre-line">{{ review().note }}</p>
      }
      <p class="text-sm text-muted">
        {{ dayOf(review().created_at)
        }}{{
          review().recorded_by
            ? ' · written down by ' + store.who(review().recorded_by)
            : ' · through their link'
        }}
      </p>
      @if (store.plans()) {
        @if (accepting()) {
          <form class="stack gap-3" (ngSubmit)="accept()">
            <label class="field">
              Where does it belong?
              <select class="input" name="place" [(ngModel)]="place">
                @for (each of places(); track each[0]) {
                  <option [value]="each[0]">{{ each[1] }}</option>
                }
              </select>
            </label>
            <label class="field">
              The version your family will follow
              <textarea class="input" rows="3" name="text" maxlength="2000" [(ngModel)]="text"></textarea>
            </label>
            <div class="row">
              <button class="button button-main button-small" [disabled]="sender.busy() || !text().trim()">
                Use this version
              </button>
              <button type="button" class="button button-small" (click)="accepting.set(false)">Cancel</button>
            </div>
          </form>
        } @else {
          <div class="row">
            @if (review().how_done || review().note) {
              <button type="button" class="button button-main button-small" (click)="start()">
                Use this
              </button>
            } @else {
              <button
                type="button"
                class="button button-main button-small"
                [disabled]="sender.busy()"
                (click)="decide({ accept: true })"
              >
                Thanks, noted
              </button>
            }
            <button
              type="button"
              class="button button-small"
              [disabled]="sender.busy()"
              (click)="decide({ accept: false })"
            >
              Set aside
            </button>
          </div>
        }
      }
      @if (sender.error(); as error) {
        <p class="problem" role="alert">{{ error }}</p>
      }
    </section>
  `,
})
export class ReviewRow {
  readonly review = input.required<Review>();
  readonly ceremony = input.required<Ceremony>();
  readonly changed = output();
  private readonly api = inject(Api);
  private readonly notices = inject(Notices);
  protected readonly store = inject(WeddingStore);
  protected readonly answers = ANSWER_NAMES;
  protected readonly dayOf = dayOf;
  protected readonly sender = new Sender();
  protected readonly accepting = signal(false);
  protected readonly text = signal('');
  /** The id of a detail to replace, or the kind of a new one. */
  protected readonly place = signal('new:other');
  protected readonly places = computed(() => [
    ...this.ceremony().details.map((each) => [each.id, `Replace “${KIND_NAMES[each.kind]}”`] as const),
    ...KINDS.map(([kind, name]) => [`new:${kind}`, `Add to “${name}”`] as const),
  ]);

  protected start(): void {
    this.text.set(this.review().how_done || this.review().note || '');
    this.accepting.set(true);
  }

  protected accept(): Promise<void> {
    const place = this.place();
    const added = place.startsWith('new:');
    return this.decide({
      accept: true,
      text: this.text(),
      kind: (added ? place.slice(4) : 'other') as DetailKind,
      detail_id: added ? null : place,
    });
  }

  protected async decide(decision: object): Promise<void> {
    const path = `${this.store.path}/reviews/${this.review().id}/decision`;
    if (await this.sender.run(() => this.api.post(path, decision))) {
      this.notices.say('Saved.');
      this.changed.emit();
    }
  }
}
