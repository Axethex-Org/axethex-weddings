import { Component, inject, input, linkedSignal, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { Api } from '../../core/api';
import { Sender, newerVersion } from '../../core/form';
import type { Ceremony, Task } from '../../core/models';
import { Dialog } from '../../shared/dialog';
import { Newer } from '../../shared/newer';
import { WeddingStore } from '../wedding/wedding-store';

export const STATUSES = [
  ['to_do', 'To do'],
  ['in_progress', 'In progress'],
  ['blocked', 'Blocked'],
  ['done', 'Done'],
  ['cancelled', 'Cancelled'],
] as const;

/** Add or change a task. */
@Component({
  selector: 'app-task-form',
  imports: [Dialog, FormsModule, Newer],
  template: `
    <app-dialog [heading]="current() ? 'Change task' : 'Add a task'" (closed)="closed.emit()">
      @if (newer(); as theirs) {
        <app-newer [rows]="rows(theirs)" (useTheirs)="use(theirs)" (keepMine)="keep(theirs)" />
      }
      <form class="stack" (ngSubmit)="save()">
        <label class="field"
          >What needs doing? <input class="input" name="title" maxlength="120" [(ngModel)]="title"
        /></label>
        <label class="field">
          Details
          <textarea class="input" rows="3" name="details" maxlength="2000" [(ngModel)]="details"></textarea>
        </label>
        <div class="grid gap-4 sm:grid-cols-2">
          <label class="field">
            For
            <select class="input" name="ceremony" [(ngModel)]="ceremony">
              <option value="">The whole wedding</option>
              @for (each of ceremonies(); track each.id) {
                <option [value]="each.id">{{ each.name }}</option>
              }
            </select>
          </label>
          <label class="field"
            >By when <input class="input" type="date" name="due" [(ngModel)]="due"
          /></label>
          <label class="field">
            Status
            <select class="input" name="status" [(ngModel)]="status">
              @for (each of statuses; track each[0]) {
                <option [value]="each[0]">{{ each[1] }}</option>
              }
            </select>
          </label>
        </div>
        <fieldset class="stack gap-2">
          <legend class="mb-2 text-sm font-semibold">Who's doing it?</legend>
          @for (person of store.members(); track person.user_id) {
            <label class="choice">
              <input
                type="checkbox"
                [checked]="owners().includes(person.user_id)"
                (change)="toggle(person.user_id)"
              />
              {{ person.display_name }}
            </label>
          }
        </fieldset>
        @if (sender.error(); as error) {
          <p class="problem" role="alert">{{ error }}</p>
        }
        <div class="row justify-between">
          <button class="button button-main" [disabled]="sender.busy() || !title().trim()">Save task</button>
          @if (current(); as task) {
            @if (store.plans() || task.created_by === store.me()) {
              <button
                type="button"
                class="button button-danger"
                [disabled]="sender.busy()"
                (click)="remove(task)"
              >
                Delete
              </button>
            }
          }
        </div>
      </form>
    </app-dialog>
  `,
})
export class TaskForm {
  readonly task = input<Task | null>(null);
  readonly ceremonies = input.required<Ceremony[]>();
  readonly closed = output();
  readonly saved = output();
  private readonly api = inject(Api);
  protected readonly store = inject(WeddingStore);
  protected readonly statuses = STATUSES;
  protected readonly sender = new Sender();
  protected readonly newer = signal<Task | null>(null);
  protected readonly current = linkedSignal(() => this.task());
  protected readonly title = linkedSignal(() => this.current()?.title ?? '');
  protected readonly details = linkedSignal(() => this.current()?.details ?? '');
  protected readonly ceremony = linkedSignal(() => this.current()?.ceremony_id ?? '');
  protected readonly due = linkedSignal(() => this.current()?.due_date ?? '');
  protected readonly status = linkedSignal(() => this.current()?.status ?? 'to_do');
  protected readonly owners = linkedSignal<string[]>(() => this.current()?.owners ?? []);
  private readonly path = `${this.store.path}/tasks`;

  protected toggle(id: string): void {
    this.owners.update((all) => (all.includes(id) ? all.filter((each) => each !== id) : [...all, id]));
  }

  protected rows(theirs: Task): (readonly [string, string])[] {
    return [
      ['Task', theirs.title],
      ['Status', STATUSES.find(([id]) => id === theirs.status)?.[1] ?? ''],
      ['By when', theirs.due_date ?? ''],
    ];
  }

  protected use(theirs: Task): void {
    this.current.set(theirs);
    this.newer.set(null);
  }

  protected async keep(theirs: Task): Promise<void> {
    this.newer.set(null);
    await this.save(theirs.version);
  }

  protected async save(version = this.current()?.version): Promise<void> {
    const body = {
      title: this.title(),
      details: this.details(),
      ceremony_id: this.ceremony() || null,
      due_date: this.due() || null,
      status: this.status(),
      owners: this.owners(),
    };
    const task = this.current();
    await this.sender.run(async () => {
      try {
        if (task) await this.api.put(`${this.path}/${task.id}`, { ...body, version });
        else await this.api.post(this.path, body);
      } catch (error) {
        this.newer.set(newerVersion<Task>(error));
        return;
      }
      this.saved.emit();
      this.closed.emit();
    });
  }

  protected async remove(task: Task): Promise<void> {
    if (await this.sender.run(() => this.api.delete(`${this.path}/${task.id}`))) {
      this.saved.emit();
      this.closed.emit();
    }
  }
}
