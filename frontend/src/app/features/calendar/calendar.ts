import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { Api } from '../../core/api';
import { fullDate, showTime, timeHere } from '../../core/dates';
import { Sender } from '../../core/form';
import type { Calendar, Ceremony, WeddingEvent } from '../../core/models';
import { Dialog } from '../../shared/dialog';
import { Empty } from '../../shared/empty';
import { Icon } from '../../shared/icon';
import { PageHeading } from '../../shared/page-heading';
import { Sticker } from '../../shared/sticker';
import { Waiting } from '../../shared/waiting';
import { WeddingStore } from '../wedding/wedding-store';
import { EventForm } from './event-form';

/** What happens when, in what order, and where two things clash. */
@Component({
  selector: 'app-calendar',
  imports: [Dialog, Empty, EventForm, FormsModule, Icon, PageHeading, RouterLink, Sticker, Waiting],
  template: `
    @if (calendar.value(); as page) {
      <div class="stack gap-6">
        <app-page-heading sticker="calendar" heading="Calendar" lead="“Not decided” is a fine answer.">
          @if (store.plans()) {
            <button type="button" class="button button-main" (click)="openNew()">
              <app-icon name="add" /> Add event
            </button>
          }
        </app-page-heading>
        @if (page.clashes.length) {
          <section class="rounded-card bg-sunshine-soft p-5" aria-labelledby="clashes">
            <h2 id="clashes">Worth a look</h2>
            <ul class="mt-2 list-disc pl-5">
              @for (clash of page.clashes; track $index) {
                <li>{{ clash.text }}</li>
              }
            </ul>
            <p class="hint mt-2">You can leave it like this if it's what you want.</p>
          </section>
        }
        @for (day of days(); track day.date) {
          <section class="stack gap-3">
            <h2 class="text-xl">{{ day.date ? fullDate(day.date) : 'Date to be decided' }}</h2>
            <ul class="stack gap-3">
              @for (event of day.events; track event.id) {
                <li class="card flex gap-4 p-4 sm:p-5">
                  <div
                    class="flex w-20 shrink-0 flex-col items-center justify-center rounded-2xl py-3 text-center font-display font-black"
                    [class]="
                      event.status === 'confirmed' ? 'bg-rose text-white' : 'bg-marigold-soft text-ink'
                    "
                  >
                    {{ event.start_time ? showTime(event.start_time) : 'Any time' }}
                  </div>
                  <div class="min-w-0 flex-1">
                    <h3 class="text-lg break-words">{{ event.title }}</h3>
                    <p class="break-words">
                      {{ event.place || 'Place to be decided'
                      }}{{ event.address ? ', ' + event.address : '' }}
                    </p>
                    @if (event.end_time) {
                      <p class="text-sm text-muted">Until {{ showTime(event.end_time) }}</p>
                    }
                    @if (timeHere(event); as here) {
                      <p class="text-sm text-muted">That's {{ here }} where you are.</p>
                    }
                    @if (event.notes) {
                      <p class="mt-1 text-sm break-words whitespace-pre-line">{{ event.notes }}</p>
                    }
                    @if (event.out_of_date) {
                      <p class="mt-2 rounded-xl bg-sunshine-soft p-3 text-sm font-semibold">
                        {{ event.out_of_date }}
                        {{ event.out_of_date === 1 ? 'household was' : 'households were' }} sent different
                        details.
                        @if (store.plans()) {
                          <a routerLink="../guests" class="link">See who</a>
                        }
                      </p>
                    }
                    <div class="row mt-2 gap-2">
                      <span
                        class="badge"
                        [class]="event.status === 'confirmed' ? 'bg-leaf-soft' : 'bg-marigold-soft'"
                        >{{ event.status === 'confirmed' ? 'Confirmed' : 'Draft' }}</span
                      >
                      @if (store.plans()) {
                        <button type="button" class="button button-small" (click)="editing.set(event)">
                          Change<span class="sr-only"> {{ event.title }}</span>
                        </button>
                      }
                    </div>
                  </div>
                </li>
              }
            </ul>
          </section>
        } @empty {
          <app-empty sticker="calendar">Nothing is on the calendar yet.</app-empty>
        }
        @if (included().length) {
          <section class="card stack" aria-labelledby="order">
            <h2 id="order" class="titled"><app-sticker name="lamp" /> The order of ceremonies</h2>
            <p class="hint">Start from what your family told us, and change anything.</p>
            <ol class="stack gap-2">
              @for (each of included(); track each.id; let index = $index, first = $first, last = $last) {
                <li class="flex flex-wrap items-center gap-2 rounded-2xl bg-ivory p-3">
                  <span
                    class="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-rose font-display font-black text-white"
                    >{{ index + 1 }}</span
                  >
                  <span class="min-w-32 flex-1">
                    <strong class="break-words">{{ each.name }}</strong>
                    @if (each.after.length) {
                      <span class="block text-sm text-muted">After {{ names(each.after) }}</span>
                    }
                  </span>
                  @if (store.plans()) {
                    @if (page.not_placed.includes(each.id)) {
                      <button type="button" class="button button-small" (click)="openNew(each.id)">
                        Choose when<span class="sr-only"> for {{ each.name }}</span>
                      </button>
                    }
                    <button type="button" class="button button-small" (click)="openAfter(each)">
                      Comes after…<span class="sr-only"> for {{ each.name }}</span>
                    </button>
                    <button
                      type="button"
                      class="button-icon"
                      [disabled]="first || sender.busy()"
                      [attr.aria-label]="'Move ' + each.name + ' up'"
                      (click)="move(index, -1)"
                    >
                      <app-icon name="up" />
                    </button>
                    <button
                      type="button"
                      class="button-icon"
                      [disabled]="last || sender.busy()"
                      [attr.aria-label]="'Move ' + each.name + ' down'"
                      (click)="move(index, 1)"
                    >
                      <app-icon name="down" />
                    </button>
                  }
                </li>
              }
            </ol>
          </section>
        }
        <section class="card stack" aria-labelledby="advised">
          <h2 id="advised" class="titled"><app-sticker name="elder" /> Dates your family was advised</h2>
          <p class="hint">
            If your tradition chooses dates with a priest, elder or calendar, write down what they said. We
            don't work out or judge auspicious dates.
          </p>
          <ul class="stack gap-3">
            @for (each of page.advised; track each.id) {
              <li class="flex items-start justify-between gap-3 rounded-2xl bg-ivory p-4">
                <span class="min-w-0 break-words">
                  <strong class="block">{{ each.advised }}</strong>
                  Advised by {{ each.advised_by }}{{ each.calendar ? ', using ' + each.calendar : ''
                  }}{{ each.worked_out_for ? ', worked out for ' + each.worked_out_for : '' }}
                </span>
                @if (store.plans()) {
                  <button
                    type="button"
                    class="button-icon"
                    [attr.aria-label]="'Delete ' + each.advised"
                    (click)="forget(each.id)"
                  >
                    <app-icon name="bin" />
                  </button>
                }
              </li>
            }
          </ul>
          @if (store.plans()) {
            <button type="button" class="button self-start" (click)="advising.set(true)">
              <app-icon name="add" /> Write down a date
            </button>
          }
        </section>
        @if (sender.error(); as error) {
          <p class="problem" role="alert">{{ error }}</p>
        }
      </div>
      @if (editing() !== undefined) {
        <app-event-form
          [event]="editing() ?? null"
          [startWith]="startWith()"
          [ceremonies]="included()"
          (saved)="calendar.value.set($event)"
          (closed)="editing.set(undefined)"
        />
      }
      @if (after(); as each) {
        <app-dialog [heading]="'What comes before ' + each.name + '?'" (closed)="after.set(null)">
          <form class="stack" (ngSubmit)="saveAfter(each)">
            @for (other of included(); track other.id) {
              @if (other.id !== each.id) {
                <label class="choice">
                  <input
                    type="checkbox"
                    [checked]="chosen().includes(other.id)"
                    (change)="toggle(other.id)"
                  />
                  {{ other.name }}
                </label>
              }
            }
            @if (sender.error(); as error) {
              <p class="problem" role="alert">{{ error }}</p>
            }
            <button class="button button-main self-start" [disabled]="sender.busy()">Save</button>
          </form>
        </app-dialog>
      }
      @if (advising()) {
        <app-dialog heading="A date you were advised" (closed)="advising.set(false)">
          <form class="stack" (ngSubmit)="advise()">
            <label class="field">
              What did they say?
              <input class="input" name="advised" maxlength="120" [(ngModel)]="advised" />
              <span class="hint">The date, and any time they gave.</span>
            </label>
            <label class="field"
              >Who advised it? <input class="input" name="by" maxlength="120" [(ngModel)]="by"
            /></label>
            <label class="field"
              >Which calendar did they use?
              <input class="input" name="used" maxlength="200" [(ngModel)]="used"
            /></label>
            <label class="field"
              >Which place was it worked out for?
              <input class="input" name="where" maxlength="200" [(ngModel)]="where"
            /></label>
            @if (sender.error(); as error) {
              <p class="problem" role="alert">{{ error }}</p>
            }
            <button
              class="button button-main self-start"
              [disabled]="sender.busy() || !advised().trim() || !by().trim()"
            >
              Save
            </button>
          </form>
        </app-dialog>
      }
    } @else {
      <app-waiting [on]="calendar" />
    }
  `,
})
export class CalendarPage {
  private readonly api = inject(Api);
  protected readonly store = inject(WeddingStore);
  protected readonly fullDate = fullDate;
  protected readonly showTime = showTime;
  protected readonly timeHere = timeHere;
  protected readonly sender = new Sender();
  protected readonly calendar = this.store.live(() => this.api.get<Calendar>(`${this.store.path}/calendar`));
  private readonly ceremonies = this.store.live(() =>
    this.api.get<Ceremony[]>(`${this.store.path}/ceremonies`),
  );
  protected readonly included = computed(() =>
    (this.ceremonies.value() ?? []).filter((each) => each.status === 'included'),
  );
  protected readonly days = computed(() => {
    const days = new Map<string, WeddingEvent[]>();
    for (const event of this.calendar.value()?.events ?? []) {
      const date = event.date ?? '';
      days.set(date, [...(days.get(date) ?? []), event]);
    }
    return [...days].map(([date, events]) => ({ date, events }));
  });
  /** The event being changed, null for a new one, or undefined when the form is closed. */
  protected readonly editing = signal<WeddingEvent | null | undefined>(undefined);
  protected readonly startWith = signal('');
  protected readonly after = signal<Ceremony | null>(null);
  protected readonly chosen = signal<string[]>([]);
  protected readonly advising = signal(false);
  protected readonly advised = signal('');
  protected readonly by = signal('');
  protected readonly used = signal('');
  protected readonly where = signal('');

  protected openNew(ceremonyId = ''): void {
    this.startWith.set(ceremonyId);
    this.editing.set(null);
  }

  protected names(ids: string[]): string {
    return this.included()
      .filter((each) => ids.includes(each.id))
      .map((each) => each.name)
      .join(', ');
  }

  protected async move(index: number, by: number): Promise<void> {
    const ids = this.included().map((each) => each.id);
    const [moved] = ids.splice(index, 1);
    if (moved) ids.splice(index + by, 0, moved);
    const body = { ceremony_ids: ids };
    await this.sender.run(() => this.api.put(`${this.store.path}/ceremonies/order`, body));
    await this.ceremonies.reload();
  }

  protected openAfter(each: Ceremony): void {
    this.chosen.set(each.after);
    this.after.set(each);
  }

  protected toggle(id: string): void {
    this.chosen.update((all) => (all.includes(id) ? all.filter((each) => each !== id) : [...all, id]));
  }

  protected async saveAfter(each: Ceremony): Promise<void> {
    const path = `${this.store.path}/ceremonies/${each.id}/after`;
    if (await this.sender.run(() => this.api.put(path, { ceremony_ids: this.chosen() }))) {
      this.after.set(null);
      await Promise.all([this.ceremonies.reload(), this.calendar.reload()]);
    }
  }

  protected async advise(): Promise<void> {
    const body = {
      advised: this.advised(),
      advised_by: this.by(),
      calendar: this.used(),
      worked_out_for: this.where(),
    };
    await this.sender.run(async () => {
      this.calendar.value.set(await this.api.post<Calendar>(`${this.store.path}/advised-dates`, body));
      this.advising.set(false);
      for (const field of [this.advised, this.by, this.used, this.where]) field.set('');
    });
  }

  protected async forget(id: string): Promise<void> {
    await this.sender.run(async () =>
      this.calendar.value.set(await this.api.delete<Calendar>(`${this.store.path}/advised-dates/${id}`)),
    );
  }
}
