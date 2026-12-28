import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Api } from '../../core/api';
import { showDate, today } from '../../core/dates';
import { Sender } from '../../core/form';
import type { Calendar, Ceremony, Preparations, SuggestedTask, Task } from '../../core/models';
import { Empty } from '../../shared/empty';
import { Icon } from '../../shared/icon';
import { PageHeading } from '../../shared/page-heading';
import { Waiting } from '../../shared/waiting';
import { Guide } from '../wedding/guide';
import { GuideStatus } from '../wedding/guide-status';
import { WeddingStore } from '../wedding/wedding-store';
import { CeremonyNeeds } from './ceremony-needs';
import { STATUSES, TaskForm } from './task-form';

const WEEK = 7 * 86_400_000;

/** Tasks, and what each ceremony needs. */
@Component({
  selector: 'app-preparations',
  imports: [CeremonyNeeds, Empty, GuideStatus, Icon, PageHeading, RouterLink, TaskForm, Waiting],
  providers: [Guide],
  template: `
    <div class="stack gap-6">
      <app-page-heading sticker="tasks" heading="Preparations">
        <a routerLink="../print" class="button"><app-icon name="print" /> Print</a>
      </app-page-heading>
      <section class="stack" aria-labelledby="tasks">
        <div class="row justify-between">
          <h2 id="tasks" class="text-2xl">Tasks</h2>
          <div class="row">
            <label class="flex items-center gap-2 text-sm font-semibold">
              <input
                type="checkbox"
                class="size-5 accent-primary"
                [checked]="mine()"
                (change)="mine.set(!mine())"
              />
              Only mine
            </label>
            @if (store.plans()) {
              <button
                type="button"
                class="button button-small"
                [disabled]="guide.sender.busy()"
                (click)="suggest()"
              >
                <app-icon name="spark" /> Suggest tasks
              </button>
            }
            <button type="button" class="button button-main button-small" (click)="editing.set(null)">
              <app-icon name="add" /> Add task
            </button>
          </div>
        </div>
        <app-guide-status [draft]="draft()" />
        @if (ideas().length) {
          <div class="ai stack rounded-card p-5">
            <div class="row justify-between">
              <h3 class="text-lg">AI suggestions</h3>
              <button type="button" class="button button-small" (click)="clear()">Clear</button>
            </div>
            <ul class="stack gap-3">
              @for (idea of ideas(); track idea.title) {
                <li class="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface p-3">
                  <span class="min-w-48 flex-1">
                    <strong class="block">{{ idea.title }}</strong>
                    <span class="text-sm">{{ idea.why }}</span>
                  </span>
                  <button
                    type="button"
                    class="button button-small"
                    [disabled]="sender.busy()"
                    (click)="take(idea)"
                  >
                    Add<span class="sr-only"> {{ idea.title }}</span>
                  </button>
                </li>
              }
            </ul>
          </div>
        }
        @if (sender.error(); as error) {
          <p class="problem" role="alert">{{ error }}</p>
        }
        @if (tasks.value()) {
          <ul class="stack gap-2">
            @for (task of shown(); track task.id) {
              <li class="card flex items-center gap-3 p-3 sm:p-4">
                <input
                  type="checkbox"
                  class="size-6 shrink-0 accent-leaf"
                  [checked]="task.status === 'done'"
                  [disabled]="sender.busy()"
                  [attr.aria-label]="'Done: ' + task.title"
                  (change)="tick(task)"
                />
                <button type="button" class="min-w-0 flex-1 text-left" (click)="editing.set(task)">
                  <strong
                    class="block break-words"
                    [class.line-through]="task.status === 'done'"
                    [class.text-muted]="task.status === 'done'"
                    >{{ task.title }}</strong
                  >
                  <span class="text-sm" [class]="late(task) ? 'font-semibold text-danger' : 'text-muted'">{{
                    about(task)
                  }}</span>
                </button>
                @if (task.status === 'blocked' || task.status === 'in_progress') {
                  <span
                    class="badge"
                    [class]="task.status === 'blocked' ? 'bg-coral-soft' : 'bg-primary-soft'"
                    >{{ statuses[task.status] }}</span
                  >
                }
              </li>
            }
          </ul>
          @if (!shown().length) {
            <app-empty sticker="tasks">{{
              mine() ? 'Nothing is waiting for you.' : 'No tasks yet.'
            }}</app-empty>
          }
        } @else {
          <app-waiting [on]="tasks" />
        }
      </section>
      <section class="stack" aria-labelledby="needs">
        <h2 id="needs" class="text-2xl">For each ceremony</h2>
        @if (all.value(); as page) {
          @for (each of included(); track each.id) {
            <app-ceremony-needs [ceremony]="each" [all]="page" (changed)="all.value.set($event)" />
          } @empty {
            <app-empty sticker="lamp"
              >Add ceremonies first.
              <a routerLink="../traditions" class="link">Go to Traditions</a></app-empty
            >
          }
          @if (included().length && !page.people.length && store.plans()) {
            <p class="hint">
              To choose who takes a role, first add people on the
              <a routerLink="../people" class="link">People page</a>.
            </p>
          }
        } @else {
          <app-waiting [on]="all" />
        }
      </section>
    </div>
    @if (editing() !== undefined) {
      <app-task-form
        [task]="editing() ?? null"
        [ceremonies]="included()"
        (saved)="tasks.reload()"
        (closed)="editing.set(undefined)"
      />
    }
  `,
})
export class PreparationsPage {
  private readonly api = inject(Api);
  protected readonly store = inject(WeddingStore);
  protected readonly guide = inject(Guide);
  protected readonly sender = new Sender();
  protected readonly statuses = Object.fromEntries(STATUSES) as Record<Task['status'], string>;
  protected readonly mine = signal(false);
  protected readonly editing = signal<Task | null | undefined>(undefined);
  protected readonly tasks = this.store.live(() => this.api.get<Task[]>(`${this.store.path}/tasks`));
  protected readonly all = this.store.live(() =>
    this.api.get<Preparations>(`${this.store.path}/preparations`),
  );
  private readonly ceremonies = this.store.live(() =>
    this.api.get<Ceremony[]>(`${this.store.path}/ceremonies`),
  );
  private readonly calendar = this.store.live(() => this.api.get<Calendar>(`${this.store.path}/calendar`));
  protected readonly included = computed(() =>
    (this.ceremonies.value() ?? []).filter((each) => each.status === 'included'),
  );
  protected readonly shown = computed(() => {
    const finished = (task: Task) => Number(task.status === 'done' || task.status === 'cancelled');
    return (this.tasks.value() ?? [])
      .filter((task) => !this.mine() || task.owners.includes(this.store.me()))
      .sort((one, two) => finished(one) - finished(two));
  });
  protected readonly draft = computed(() => this.guide.latest('tasks'));
  protected readonly ideas = computed(() => {
    const known = new Set((this.tasks.value() ?? []).map((task) => task.title.toLocaleLowerCase()));
    return (this.draft()?.tasks?.tasks ?? []).filter((idea) => !known.has(idea.title.toLocaleLowerCase()));
  });

  protected late(task: Task): boolean {
    return !!task.due_date && task.due_date < today() && !['done', 'cancelled'].includes(task.status);
  }

  protected about(task: Task): string {
    const who = task.owners.map((id) => this.store.name(id)).join(', ') || 'Nobody yet';
    const ceremony = this.included().find((each) => each.id === task.ceremony_id)?.name;
    const due = task.due_date ? `by ${showDate(task.due_date, false)}` : '';
    const state = task.status === 'cancelled' ? 'Cancelled' : '';
    return [who, due, ceremony, state].filter(Boolean).join(' · ');
  }

  protected suggest(): Promise<void> {
    return this.guide.ask({ kind: 'tasks' });
  }

  protected async clear(): Promise<void> {
    const draft = this.draft();
    if (draft) await this.guide.clear(draft);
  }

  /** Work out a due date only from a day that the family has chosen. */
  private due(idea: SuggestedTask, ceremonyId: string | undefined): string | null {
    const events = (this.calendar.value()?.events ?? []).filter((each) => each.date);
    const own = events.find((each) => each.ceremony_id === ceremonyId)?.date;
    const day = own ?? this.store.wedding.value()?.start_date ?? events[0]?.date;
    if (!day || idea.weeks_before === null) return null;
    const due = new Date(new Date(`${day}T00:00:00Z`).getTime() - idea.weeks_before * WEEK)
      .toISOString()
      .slice(0, 10);
    return due < today() ? null : due;
  }

  protected async take(idea: SuggestedTask): Promise<void> {
    const name = idea.ceremony.toLocaleLowerCase();
    const ceremony = this.included().find((each) => each.name.toLocaleLowerCase() === name);
    const body = {
      title: idea.title,
      details: idea.details,
      ceremony_id: ceremony?.id ?? null,
      due_date: this.due(idea, ceremony?.id),
    };
    await this.sender.run(() => this.api.post(`${this.store.path}/tasks`, body));
    await this.tasks.reload();
  }

  protected async tick(task: Task): Promise<void> {
    const { id, title, details, ceremony_id, due_date, owners, version } = task;
    const status = task.status === 'done' ? 'to_do' : 'done';
    const body = { title, details, ceremony_id, due_date, owners, version, status };
    await this.sender.run(() => this.api.put(`${this.store.path}/tasks/${id}`, body));
    await this.tasks.reload();
  }
}
