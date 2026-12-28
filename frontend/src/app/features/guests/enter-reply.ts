import { Component, computed, inject, input, output, viewChild } from '@angular/core';

import { Api } from '../../core/api';
import { Sender } from '../../core/form';
import type { Household, WeddingEvent } from '../../core/models';
import { Dialog } from '../../shared/dialog';
import { WeddingStore } from '../wedding/wedding-store';
import { ReplyFields } from './reply-fields';

/** Type in a reply that came by phone or in person. */
@Component({
  selector: 'app-enter-reply',
  imports: [Dialog, ReplyFields],
  template: `
    <app-dialog [heading]="'Reply from ' + household().name" (closed)="closed.emit()">
      <form class="stack" (submit)="$event.preventDefault(); save()">
        <app-reply-fields
          [events]="asked()"
          [size]="household().adults + household().children"
          [reply]="household().reply"
        />
        @if (sender.error(); as error) {
          <p class="problem" role="alert">{{ error }}</p>
        }
        <button class="button button-main self-start" [disabled]="sender.busy()">Save reply</button>
      </form>
    </app-dialog>
  `,
})
export class EnterReply {
  readonly household = input.required<Household>();
  readonly events = input.required<WeddingEvent[]>();
  readonly closed = output();
  readonly saved = output();
  private readonly api = inject(Api);
  private readonly path = `${inject(WeddingStore).path}/guests`;
  private readonly fields = viewChild.required(ReplyFields);
  protected readonly sender = new Sender();
  protected readonly asked = computed(() =>
    this.events().filter((event) => this.household().event_ids.includes(event.id)),
  );

  protected async save(): Promise<void> {
    const given = this.fields().given();
    const worked = await this.sender.run(async () => {
      if (!given) throw new Error('Choose an answer for at least one event.');
      await this.api.put(`${this.path}/${this.household().id}/reply`, given);
    });
    if (worked) {
      this.saved.emit();
      this.closed.emit();
    }
  }
}
