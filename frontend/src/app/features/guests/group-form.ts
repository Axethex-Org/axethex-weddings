import { Component, inject, input, linkedSignal, output } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { Api } from '../../core/api';
import { Sender } from '../../core/form';
import type { GuestGroup, GuestList, WeddingEvent } from '../../core/models';
import { Dialog } from '../../shared/dialog';
import { WeddingStore } from '../wedding/wedding-store';
import { EventChoice } from './event-choice';

/** Add or change a group of households that are invited to the same events. */
@Component({
  selector: 'app-group-form',
  imports: [Dialog, EventChoice, FormsModule],
  template: `
    <app-dialog [heading]="group() ? 'Change group' : 'Add a group'" (closed)="closed.emit()">
      <form class="stack" (ngSubmit)="save()">
        <label class="field">
          Group name
          <input
            class="input"
            name="name"
            maxlength="120"
            placeholder="For example: College friends"
            [(ngModel)]="name"
          />
          <span class="hint">Guests never see this.</span>
        </label>
        <app-event-choice [events]="events()" [(chosen)]="chosen" />
        @if (sender.error(); as error) {
          <p class="problem" role="alert">{{ error }}</p>
        }
        <div class="row justify-between">
          <button class="button button-main" [disabled]="sender.busy() || !name().trim()">Save group</button>
          @if (group(); as each) {
            <button
              type="button"
              class="button button-danger"
              [disabled]="sender.busy()"
              (click)="remove(each)"
            >
              Delete, and keep its households
            </button>
          }
        </div>
      </form>
    </app-dialog>
  `,
})
export class GroupForm {
  readonly group = input<GuestGroup | null>(null);
  readonly events = input.required<WeddingEvent[]>();
  readonly closed = output();
  readonly saved = output<GuestList>();
  private readonly api = inject(Api);
  private readonly path = `${inject(WeddingStore).path}/guest-groups`;
  protected readonly sender = new Sender();
  protected readonly name = linkedSignal(() => this.group()?.name ?? '');
  protected readonly chosen = linkedSignal<string[]>(() => this.group()?.event_ids ?? []);

  protected async save(): Promise<void> {
    const body = { name: this.name(), event_ids: this.chosen() };
    const group = this.group();
    await this.send(() =>
      group
        ? this.api.put<GuestList>(`${this.path}/${group.id}`, body)
        : this.api.post<GuestList>(this.path, body),
    );
  }

  protected async remove(group: GuestGroup): Promise<void> {
    await this.send(() => this.api.delete<GuestList>(`${this.path}/${group.id}`));
  }

  private async send(action: () => Promise<GuestList>): Promise<void> {
    await this.sender.run(async () => {
      this.saved.emit(await action());
      this.closed.emit();
    });
  }
}
