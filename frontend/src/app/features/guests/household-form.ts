import { Component, inject, input, linkedSignal, output } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { Api } from '../../core/api';
import { Sender } from '../../core/form';
import type { GuestList, Household, WeddingEvent } from '../../core/models';
import { Notices } from '../../core/notices';
import { Dialog } from '../../shared/dialog';
import { WeddingStore } from '../wedding/wedding-store';
import { EventChoice } from './event-choice';

/** Add or change a household. */
@Component({
  selector: 'app-household-form',
  imports: [Dialog, EventChoice, FormsModule],
  template: `
    <app-dialog [heading]="household() ? 'Change household' : 'Add a household'" (closed)="closed.emit()">
      <form class="stack" (ngSubmit)="save()">
        <label class="field">
          Household name
          <input class="input" name="name" maxlength="120" [(ngModel)]="name" />
          <span class="hint">As it should read on their invitation.</span>
        </label>
        <div class="grid grid-cols-2 gap-4">
          <label class="field"
            >Adults <input class="input" type="number" min="0" max="100" name="adults" [(ngModel)]="adults"
          /></label>
          <label class="field"
            >Children
            <input class="input" type="number" min="0" max="100" name="children" [(ngModel)]="children"
          /></label>
        </div>
        <label class="field">
          Group
          <select class="input" name="group" [(ngModel)]="group">
            <option value="">No group</option>
            @for (each of guests().groups; track each.id) {
              <option [value]="each.id">{{ each.name }}</option>
            }
          </select>
        </label>
        <label class="field">
          Language
          <select class="input" name="language" [(ngModel)]="language">
            <option value="en">English</option>
            <option value="hi">Hindi</option>
          </select>
        </label>
        <label class="field">
          WhatsApp number
          <input
            class="input"
            type="tel"
            name="phone"
            maxlength="40"
            placeholder="+91 …"
            [(ngModel)]="phone"
          />
          <span class="hint"
            >Optional. Without it, you choose the chat in WhatsApp. Guests never see it.</span
          >
        </label>
        <label class="choice">
          <input type="checkbox" name="own" [(ngModel)]="own" />
          Choose events for this household alone, not from its group.
        </label>
        @if (own()) {
          <app-event-choice [events]="events()" [(chosen)]="chosen" />
        }
        <label class="choice">
          <input type="checkbox" name="quiet" [(ngModel)]="quiet" />
          They asked for no more messages.
        </label>
        @if (sender.error(); as error) {
          <p class="problem" role="alert">{{ error }}</p>
        }
        <div class="row justify-between">
          <button class="button button-main" [disabled]="sender.busy() || !name().trim()">
            Save household
          </button>
          @if (household(); as each) {
            <button
              type="button"
              class="button button-danger"
              [disabled]="sender.busy()"
              (click)="remove(each)"
            >
              Delete
            </button>
          }
        </div>
      </form>
    </app-dialog>
  `,
})
export class HouseholdForm {
  readonly household = input<Household | null>(null);
  readonly guests = input.required<GuestList>();
  readonly events = input.required<WeddingEvent[]>();
  readonly closed = output();
  readonly saved = output<GuestList>();
  private readonly api = inject(Api);
  private readonly notices = inject(Notices);
  private readonly path = `${inject(WeddingStore).path}/guests`;
  protected readonly sender = new Sender();
  protected readonly name = linkedSignal(() => this.household()?.name ?? '');
  protected readonly adults = linkedSignal<number | null>(() => this.household()?.adults ?? 2);
  protected readonly children = linkedSignal<number | null>(() => this.household()?.children ?? 0);
  protected readonly group = linkedSignal(() => this.household()?.group_id ?? '');
  protected readonly language = linkedSignal(() => this.household()?.language ?? 'en');
  protected readonly phone = linkedSignal(() => this.household()?.phone ?? '');
  protected readonly quiet = linkedSignal(() => this.household()?.no_more_messages ?? false);
  protected readonly own = linkedSignal(() => this.household()?.own_events ?? false);
  protected readonly chosen = linkedSignal(() => this.household()?.event_ids ?? []);

  protected async save(): Promise<void> {
    const body = {
      name: this.name(),
      adults: this.adults() ?? 0,
      children: this.children() ?? 0,
      group_id: this.group() || null,
      language: this.language(),
      phone: this.phone(),
      no_more_messages: this.quiet(),
      event_ids: this.own() ? this.chosen() : null,
    };
    const household = this.household();
    await this.sender.run(async () => {
      this.saved.emit(
        household
          ? await this.api.put<GuestList>(`${this.path}/${household.id}`, body)
          : await this.api.post<GuestList>(this.path, body),
      );
      this.closed.emit();
    });
  }

  protected async remove(household: Household): Promise<void> {
    const sure = await this.notices.ask({
      title: `Delete ${household.name}?`,
      text: 'Their details and reply are deleted, and their link stops working.',
      action: 'Delete household',
      danger: true,
    });
    if (!sure) return;
    await this.sender.run(async () => {
      this.saved.emit(await this.api.delete<GuestList>(`${this.path}/${household.id}`));
      this.closed.emit();
    });
  }
}
