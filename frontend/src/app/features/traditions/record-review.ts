import { Component, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { Api } from '../../core/api';
import { Sender } from '../../core/form';
import type { Ceremony, Review } from '../../core/models';
import { Dialog } from '../../shared/dialog';
import { WeddingStore } from '../wedding/wedding-store';
import { ANSWER_NAMES } from './kinds';

/** Write down what an elder says, for example during a call. */
@Component({
  selector: 'app-record-review',
  imports: [Dialog, FormsModule],
  template: `
    <app-dialog [heading]="'What did they say about ' + ceremony().name + '?'" (closed)="closed.emit()">
      <form class="stack" (ngSubmit)="save()">
        <label class="field">
          Whose words are these?
          <input class="input" name="who" maxlength="120" [(ngModel)]="who" placeholder="For example: Nani" />
        </label>
        <label class="field">
          How was this done in their family?
          <textarea class="input" rows="4" name="how" maxlength="2000" [(ngModel)]="how"></textarea>
          <span class="hint">Ask this first, before you read them what we have.</span>
        </label>
        <label class="field">
          Then, about what we have
          <select class="input" name="answer" [(ngModel)]="answer">
            @for (each of answers; track each[0]) {
              <option [value]="each[0]">{{ each[1] }}</option>
            }
          </select>
        </label>
        <label class="field">
          Anything else
          <textarea class="input" rows="2" name="note" maxlength="2000" [(ngModel)]="note"></textarea>
        </label>
        <label class="choice">
          <input type="checkbox" name="named" [(ngModel)]="named" /> They're happy to be named beside this
          custom.
        </label>
        @if (sender.error(); as error) {
          <p class="problem" role="alert">{{ error }}</p>
        }
        <button class="button button-main self-start" [disabled]="sender.busy() || !who().trim()">
          Save their words
        </button>
      </form>
    </app-dialog>
  `,
})
export class RecordReview {
  readonly ceremony = input.required<Ceremony>();
  readonly closed = output();
  readonly saved = output();
  private readonly api = inject(Api);
  private readonly store = inject(WeddingStore);
  protected readonly answers = Object.entries(ANSWER_NAMES);
  protected readonly sender = new Sender();
  protected readonly who = signal('');
  protected readonly how = signal('');
  protected readonly note = signal('');
  protected readonly answer = signal<Review['answer']>('confirm');
  protected readonly named = signal(false);

  protected async save(): Promise<void> {
    const body = {
      reviewer_name: this.who(),
      how_done: this.how(),
      note: this.note(),
      answer: this.answer(),
      may_name: this.named(),
    };
    const path = `${this.store.path}/ceremonies/${this.ceremony().id}/reviews`;
    if (await this.sender.run(() => this.api.post(path, body))) {
      this.saved.emit();
      this.closed.emit();
    }
  }
}
