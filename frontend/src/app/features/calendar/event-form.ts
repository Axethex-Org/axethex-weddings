import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { Api } from '../../core/api';
import { Sender, startingWith } from '../../core/form';
import type { Calendar, Ceremony, WeddingEvent } from '../../core/models';
import { Notices } from '../../core/notices';
import { Dialog } from '../../shared/dialog';
import { WeddingStore } from '../wedding/wedding-store';

/** Add or change an event. Anything but the title can stay undecided. */
@Component({
  selector: 'app-event-form',
  imports: [Dialog, FormsModule],
  template: `
    <app-dialog [heading]="event() ? 'Change event' : 'Add to the calendar'" (closed)="closed.emit()">
      <form class="stack" (ngSubmit)="save()">
        <label class="field">
          Ceremony
          <select class="input" name="ceremony" [ngModel]="ceremony()" (ngModelChange)="pick($event)">
            <option value="">Something else</option>
            @for (each of ceremonies(); track each.id) {
              <option [value]="each.id">{{ each.name }}</option>
            }
          </select>
        </label>
        <label class="field">
          Title
          <input class="input" name="title" maxlength="120" [(ngModel)]="title" />
          <span class="hint">Guests see this on their invitation.</span>
        </label>
        <div class="grid gap-4 sm:grid-cols-3">
          <label class="field">Date <input class="input" type="date" name="date" [(ngModel)]="date" /></label>
          <label class="field"
            >Starts <input class="input" type="time" name="start" [(ngModel)]="start"
          /></label>
          <label class="field">Ends <input class="input" type="time" name="end" [(ngModel)]="end" /></label>
        </div>
        <label class="field">
          Place
          <input class="input" name="place" maxlength="200" [(ngModel)]="place" />
        </label>
        <label class="field">
          Address
          <input class="input" name="address" maxlength="200" [(ngModel)]="address" />
        </label>
        <label class="field">
          Time zone
          <select class="input" name="zone" [(ngModel)]="zone">
            @for (each of zones; track each) {
              <option [value]="each">{{ each.replaceAll('_', ' ') }}</option>
            }
          </select>
        </label>
        <label class="field">
          Notes for the family
          <textarea class="input" rows="2" name="notes" maxlength="2000" [(ngModel)]="notes"></textarea>
          <span class="hint">Guests don't see these.</span>
        </label>
        <label class="choice">
          <input type="checkbox" name="confirmed" [(ngModel)]="confirmed" />
          <span>The family has agreed on this. Until then it's a draft, and can't go on an invitation.</span>
        </label>
        @if (problem() || sender.error(); as error) {
          <p class="problem" role="alert">{{ error }}</p>
        }
        <div class="row justify-between">
          <button class="button button-main" [disabled]="sender.busy()">Save event</button>
          @if (event()) {
            <button type="button" class="button button-danger" [disabled]="sender.busy()" (click)="remove()">
              Delete
            </button>
          }
        </div>
      </form>
    </app-dialog>
  `,
})
export class EventForm {
  readonly event = input<WeddingEvent | null>(null);
  readonly startWith = input<string>('');
  readonly ceremonies = input.required<Ceremony[]>();
  readonly closed = output();
  readonly saved = output<Calendar>();
  private readonly api = inject(Api);
  private readonly store = inject(WeddingStore);
  private readonly notices = inject(Notices);
  protected readonly sender = new Sender();
  protected readonly problem = signal('');
  protected readonly zones = [
    ...new Set([...Intl.supportedValuesOf('timeZone'), 'Asia/Kolkata', 'UTC']),
  ].sort();
  protected readonly ceremony = startingWith(() => this.event()?.ceremony_id ?? this.startWith());
  protected readonly title = startingWith(() => this.event()?.title ?? this.nameOf(this.startWith()));
  protected readonly date = startingWith(() => this.event()?.date ?? '');
  protected readonly start = startingWith(() => this.event()?.start_time?.slice(0, 5) ?? '');
  protected readonly end = startingWith(() => this.event()?.end_time?.slice(0, 5) ?? '');
  protected readonly place = startingWith(() => this.event()?.place ?? '');
  protected readonly address = startingWith(() => this.event()?.address ?? '');
  protected readonly notes = startingWith(() => this.event()?.notes ?? '');
  protected readonly zone = startingWith(
    () => this.event()?.time_zone ?? this.store.wedding.value()?.time_zone ?? 'Asia/Kolkata',
  );
  protected readonly confirmed = startingWith(() => this.event()?.status === 'confirmed');
  private readonly path = computed(() => `${this.store.path}/events`);

  private nameOf(id: string): string {
    return this.ceremonies().find((each) => each.id === id)?.name ?? '';
  }

  protected pick(id: string): void {
    if (!this.title() || this.title() === this.nameOf(this.ceremony())) this.title.set(this.nameOf(id));
    this.ceremony.set(id);
  }

  protected async save(): Promise<void> {
    this.problem.set(this.check());
    if (this.problem()) return;
    const body = {
      title: this.title(),
      ceremony_id: this.ceremony() || null,
      date: this.date() || null,
      start_time: this.start() || null,
      end_time: this.end() || null,
      place: this.place(),
      address: this.address(),
      notes: this.notes(),
      time_zone: this.zone(),
      status: this.confirmed() ? 'confirmed' : 'draft',
    };
    const event = this.event();
    await this.sender.run(async () => {
      this.saved.emit(
        event
          ? await this.api.put<Calendar>(`${this.path()}/${event.id}`, { ...body, version: event.version })
          : await this.api.post<Calendar>(this.path(), body),
      );
      this.closed.emit();
    });
  }

  private check(): string {
    if (!this.title().trim()) return 'Give it a title.';
    if (this.start() && !this.date()) return 'Choose a date to go with the time.';
    if (this.end() && !this.start()) return 'Add a start time too.';
    if (this.confirmed() && !this.date()) return 'Choose a date before you confirm it.';
    return '';
  }

  protected async remove(): Promise<void> {
    const sure = await this.notices.ask({
      title: 'Delete this event?',
      text: 'Any replies from guests about it are deleted too.',
      action: 'Delete event',
      danger: true,
    });
    if (!sure) return;
    await this.sender.run(async () => {
      this.saved.emit(await this.api.delete<Calendar>(`${this.path()}/${this.event()?.id}`));
      this.closed.emit();
    });
  }
}
