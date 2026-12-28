import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { Api } from '../../core/api';
import { fullDate, showDate, showTime } from '../../core/dates';
import type { Calendar, Ceremony, Preparations, Task, WeddingEvent } from '../../core/models';
import { Icon } from '../../shared/icon';
import { Waiting } from '../../shared/waiting';
import { KIND_NAMES } from '../traditions/kinds';
import { WeddingStore } from '../wedding/wedding-store';

/** One sheet for each ceremony, or for the whole plan, to print. */
@Component({
  selector: 'app-print',
  imports: [FormsModule, Icon, RouterLink, Waiting],
  template: `
    <div class="no-print card row mb-5 items-end justify-between">
      <label class="field min-w-0">
        What to print
        <select class="input" name="which" [(ngModel)]="which">
          <option value="">The whole plan</option>
          @for (each of included(); track each.id) {
            <option [value]="each.id">{{ each.name }}</option>
          }
        </select>
      </label>
      <div class="row">
        <a routerLink="../preparations" class="link text-sm">Back</a>
        <button type="button" class="button button-main" (click)="print()">
          <app-icon name="print" /> Print
        </button>
      </div>
    </div>
    @if (all.value(); as page) {
      <h1 class="mb-1">
        {{ store.wedding.value()?.partner_one }} & {{ store.wedding.value()?.partner_two }}
      </h1>
      <p class="mb-5 text-muted">This has your family's private details. Please look after it.</p>
      <div class="stack gap-6">
        @for (each of chosen(); track each.id) {
          <section class="card stack gap-3">
            <h2 class="text-2xl">{{ each.name }}</h2>
            @for (event of eventsOf(each.id); track event.id) {
              <p class="font-semibold">{{ when(event) }}</p>
            }
            <div class="grid gap-4 sm:grid-cols-2">
              <div>
                <h3>Who does what</h3>
                <ul class="mt-1">
                  @for (role of rolesOf(page, each.id); track role.id) {
                    <li>
                      {{ role.role }}: {{ who(page, role.person_id)
                      }}{{ role.status === 'confirmed' ? '' : ' (not confirmed)' }}
                    </li>
                  } @empty {
                    <li class="text-muted">Not decided</li>
                  }
                </ul>
              </div>
              <div>
                <h3>What it needs</h3>
                <ul class="mt-1">
                  @for (item of itemsOf(page, each.id); track item.id) {
                    <li>{{ item.done ? '☑' : '☐' }} {{ item.title }}</li>
                  } @empty {
                    <li class="text-muted">Nothing listed</li>
                  }
                </ul>
              </div>
            </div>
            @for (detail of each.details; track detail.id) {
              @if (detail.state === 'confirmed') {
                <div>
                  <h3>{{ kinds[detail.kind] }}</h3>
                  <p class="break-words whitespace-pre-line">{{ detail.text }}</p>
                </div>
              } @else if (detail.state === 'to_confirm') {
                <p>Still to ask: {{ detail.question }} ______________________</p>
              }
            }
          </section>
        }
        @if (!which() && open().length) {
          <section class="card">
            <h2>Tasks still to do</h2>
            <ul class="mt-2">
              @for (task of open(); track task.id) {
                <li>☐ {{ task.title }}{{ task.due_date ? ', by ' + showDate(task.due_date) : '' }}</li>
              }
            </ul>
          </section>
        }
      </div>
    } @else {
      <app-waiting [on]="all" />
    }
  `,
})
export class PrintPage {
  private readonly api = inject(Api);
  protected readonly store = inject(WeddingStore);
  protected readonly kinds = KIND_NAMES;
  protected readonly showDate = showDate;
  protected readonly which = signal('');
  protected readonly all = this.store.live(() =>
    this.api.get<Preparations>(`${this.store.path}/preparations`),
  );
  private readonly ceremonies = this.store.live(() =>
    this.api.get<Ceremony[]>(`${this.store.path}/ceremonies`),
  );
  private readonly calendar = this.store.live(() => this.api.get<Calendar>(`${this.store.path}/calendar`));
  private readonly tasks = this.store.live(() => this.api.get<Task[]>(`${this.store.path}/tasks`));
  protected readonly included = computed(() =>
    (this.ceremonies.value() ?? []).filter((each) => each.status === 'included'),
  );
  protected readonly chosen = computed(() =>
    this.included().filter((each) => !this.which() || each.id === this.which()),
  );
  protected readonly open = computed(() =>
    (this.tasks.value() ?? []).filter((task) => !['done', 'cancelled'].includes(task.status)),
  );

  protected eventsOf(id: string): WeddingEvent[] {
    return (this.calendar.value()?.events ?? []).filter((event) => event.ceremony_id === id);
  }

  protected rolesOf(page: Preparations, id: string): Preparations['roles'] {
    return page.roles.filter((role) => role.ceremony_id === id);
  }

  protected itemsOf(page: Preparations, id: string): Preparations['items'] {
    return page.items.filter((item) => item.ceremony_id === id);
  }

  protected who(page: Preparations, id: string | null | undefined): string {
    return page.people.find((each) => each.id === id)?.name ?? '______________';
  }

  protected when(event: WeddingEvent): string {
    const date = event.date ? fullDate(event.date) : 'Date to be decided';
    const time = event.start_time ? showTime(event.start_time) : '';
    const draft = event.status === 'draft' ? '(draft)' : '';
    return [date, time, event.place, draft].filter(Boolean).join(', ');
  }

  protected print(): void {
    window.print();
  }
}
