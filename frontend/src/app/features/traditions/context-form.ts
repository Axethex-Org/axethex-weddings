import { Component, inject, input, linkedSignal, output } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { Api } from '../../core/api';
import { Sender } from '../../core/form';
import type { TraditionContext, Traditions } from '../../core/models';
import { Notices } from '../../core/notices';
import { Dialog } from '../../shared/dialog';
import { WeddingStore } from '../wedding/wedding-store';
import { listed } from '../weddings/wedding-form';

type Words = Omit<TraditionContext, 'known_ceremonies'>;

const PLACES: readonly (readonly [keyof Words, string])[] = [
  ['country', 'Country'],
  ['state', 'State or region'],
  ['district', 'District'],
  ['town', 'Town or ancestral village'],
];

/** One side's answers about where it comes from and what it knows. All are optional. */
@Component({
  selector: 'app-context-form',
  imports: [Dialog, FormsModule],
  template: `
    <app-dialog [heading]="name() + '’s side of the family'" (closed)="closed.emit()">
      <p>
        Answer what you like, in your own words. “We don't know” is fine too. We never guess any of this from
        a name or a place.
      </p>
      <form class="stack" (ngSubmit)="save()">
        <div class="grid gap-4 sm:grid-cols-2">
          @for (each of places; track each[0]) {
            <label class="field">
              {{ each[1] }}
              <input
                class="input"
                [name]="each[0]"
                maxlength="200"
                [ngModel]="words()[each[0]]"
                (ngModelChange)="set(each[0], $event)"
              />
            </label>
          }
        </div>
        <label class="field">
          Religion, community or tradition
          <input
            class="input"
            name="tradition"
            maxlength="200"
            [ngModel]="words().tradition"
            (ngModelChange)="set('tradition', $event)"
          />
          <span class="hint">Only if you'd like to say, in the words your family uses.</span>
        </label>
        <label class="field">
          Languages
          <input
            class="input"
            name="languages"
            maxlength="200"
            [ngModel]="words().languages"
            (ngModelChange)="set('languages', $event)"
          />
        </label>
        <label class="field">
          Ceremonies you already know by name
          <textarea class="input" rows="2" name="known" [(ngModel)]="known"></textarea>
          <span class="hint">Separate them with commas, and spell them your family's way.</span>
        </label>
        <label class="field">
          Customs you remember
          <textarea
            class="input"
            rows="4"
            name="customs"
            maxlength="2000"
            [ngModel]="words().customs"
            (ngModelChange)="set('customs', $event)"
          ></textarea>
          <span class="hint">Leave out people's names. AI reads this when you ask for suggestions.</span>
        </label>
        @if (sender.error(); as error) {
          <p class="problem" role="alert">{{ error }}</p>
        }
        <button class="button button-main self-start" [disabled]="sender.busy()">Save answers</button>
      </form>
    </app-dialog>
  `,
})
export class ContextForm {
  readonly side = input.required<'one' | 'two'>();
  readonly name = input.required<string>();
  readonly context = input.required<TraditionContext>();
  readonly closed = output();
  readonly saved = output<Traditions>();
  private readonly api = inject(Api);
  private readonly store = inject(WeddingStore);
  private readonly notices = inject(Notices);
  protected readonly places = PLACES;
  protected readonly sender = new Sender();
  protected readonly words = linkedSignal<Words>(() => this.context());
  protected readonly known = linkedSignal(() => this.context().known_ceremonies.join(', '));

  protected set(key: keyof Words, value: string): void {
    this.words.update((words) => ({ ...words, [key]: value }));
  }

  protected async save(): Promise<void> {
    await this.sender.run(async () => {
      const body = { ...this.words(), known_ceremonies: listed(this.known()) };
      this.saved.emit(await this.api.put<Traditions>(`${this.store.path}/traditions/${this.side()}`, body));
      this.notices.say('Saved.');
      this.closed.emit();
    });
  }
}
