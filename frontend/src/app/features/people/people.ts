import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import { Api } from '../../core/api';
import { Sender } from '../../core/form';
import type { Helper, Person, Preparations } from '../../core/models';
import { Notices, type Question } from '../../core/notices';
import { Avatar } from '../../shared/avatar';
import { Dialog } from '../../shared/dialog';
import { Empty } from '../../shared/empty';
import { Icon } from '../../shared/icon';
import { PageHeading } from '../../shared/page-heading';
import { Sticker } from '../../shared/sticker';
import { Waiting } from '../../shared/waiting';
import { Activity } from '../wedding/activity';
import { WeddingStore } from '../wedding/wedding-store';
import { Invite } from './invite';

/** The relatives who plan with the app, and everyone else who takes part. */
@Component({
  selector: 'app-people',
  imports: [Activity, Avatar, Dialog, Empty, FormsModule, Icon, Invite, PageHeading, Sticker, Waiting],
  template: `
    <div class="stack gap-6">
      <app-page-heading sticker="people" heading="People">
        @if (store.organises()) {
          <button type="button" class="button button-main" (click)="inviting.set(true)">
            <app-icon name="add" /> Invite relatives
          </button>
        }
      </app-page-heading>
      @if (sender.error(); as error) {
        <p class="problem" role="alert">{{ error }}</p>
      }
      <section class="card stack" aria-labelledby="planning">
        <h2 id="planning">Planning together</h2>
        <ul class="divide-y divide-line">
          @for (person of store.members(); track person.user_id) {
            <li class="row justify-between py-3">
              <span class="flex min-w-0 items-center gap-3">
                <app-avatar [name]="person.display_name" [colour]="person.colour" />
                <span class="min-w-0">
                  <strong class="block break-words">
                    {{ person.display_name }}{{ person.user_id === store.me() ? ' (you)' : '' }}
                  </strong>
                  <span class="text-sm text-muted">{{ roles[person.role] }}</span>
                </span>
              </span>
              @if (store.organises() && person.role !== 'organiser') {
                <span class="row gap-2">
                  <button
                    type="button"
                    class="button button-small"
                    [disabled]="sender.busy()"
                    (click)="change(person)"
                  >
                    Make {{ person.role === 'coordinator' ? 'contributor' : 'coordinator'
                    }}<span class="sr-only">: {{ person.display_name }}</span>
                  </button>
                  <button
                    type="button"
                    class="button button-small"
                    [disabled]="sender.busy()"
                    (click)="handOver(person)"
                  >
                    Hand over<span class="sr-only"> to {{ person.display_name }}</span>
                  </button>
                  <button
                    type="button"
                    class="link px-2 text-sm"
                    [disabled]="sender.busy()"
                    (click)="remove(person)"
                  >
                    Remove<span class="sr-only"> {{ person.display_name }}</span>
                  </button>
                </span>
              } @else if (person.user_id === store.me() && !store.organises()) {
                <button type="button" class="button button-small" (click)="leave()">Leave</button>
              }
            </li>
          }
        </ul>
      </section>
      <section class="stack" aria-labelledby="helpers">
        <div class="row justify-between">
          <div>
            <h2 id="helpers" class="text-2xl">Everyone taking part</h2>
            <p class="hint">Relatives and friends who help at a ceremony. They need no account.</p>
          </div>
          @if (store.plans()) {
            <button type="button" class="button" (click)="open(null)">
              <app-icon name="add" /> Add someone
            </button>
          }
        </div>
        @if (all.value(); as page) {
          <ul class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            @for (person of page.people; track person.id) {
              <li class="card flex items-start gap-3 p-4 sm:p-4">
                <app-sticker name="flower" size="size-9" />
                <span class="min-w-0 flex-1 break-words">
                  <strong class="block">{{ person.name }}</strong>
                  @if (person.relationship) {
                    <span class="block text-sm text-muted">{{ person.relationship }}</span>
                  }
                  @for (role of rolesOf(page, person.id); track role.id) {
                    <span
                      class="badge mt-1 mr-1"
                      [class]="role.status === 'confirmed' ? 'bg-leaf-soft' : 'bg-marigold-soft'"
                      >{{ role.role }}{{ role.status === 'confirmed' ? '' : '?' }}</span
                    >
                  }
                </span>
                @if (store.plans()) {
                  <button
                    type="button"
                    class="button-icon"
                    [attr.aria-label]="'Change ' + person.name"
                    (click)="open(person)"
                  >
                    <app-icon name="edit" />
                  </button>
                }
              </li>
            }
          </ul>
          @if (!page.people.length) {
            <app-empty sticker="people">Add the people you'd like to give a part to.</app-empty>
          }
        } @else {
          <app-waiting [on]="all" />
        }
      </section>
      <app-activity />
    </div>
    @if (inviting()) {
      <app-invite (closed)="inviting.set(false)" />
    }
    @if (editing() !== undefined) {
      <app-dialog [heading]="editing() ? 'Change details' : 'Add someone'" (closed)="editing.set(undefined)">
        <form class="stack" (ngSubmit)="save()">
          <label class="field"
            >Name <input class="input" name="name" maxlength="120" [(ngModel)]="name"
          /></label>
          <label class="field">
            Who they are to the family
            <input class="input" name="relationship" maxlength="200" [(ngModel)]="relationship" />
            <span class="hint">In your family's own word, such as mausi, uncle or neighbour.</span>
          </label>
          <label class="field">
            Notes
            <textarea class="input" rows="3" name="notes" maxlength="2000" [(ngModel)]="notes"></textarea>
          </label>
          @if (sender.error(); as error) {
            <p class="problem" role="alert">{{ error }}</p>
          }
          <div class="row justify-between">
            <button class="button button-main" [disabled]="sender.busy() || !name().trim()">Save</button>
            @if (editing(); as person) {
              <button
                type="button"
                class="button button-danger"
                [disabled]="sender.busy()"
                (click)="forget(person)"
              >
                Remove
              </button>
            }
          </div>
        </form>
      </app-dialog>
    }
  `,
})
export class People {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly notices = inject(Notices);
  protected readonly store = inject(WeddingStore);
  protected readonly roles: Record<Person['role'], string> = {
    organiser: 'Organiser: everything',
    coordinator: 'Coordinator: everything except people and deleting',
    contributor: 'Contributor: ceremonies, calendar and tasks',
  };
  protected readonly sender = new Sender();
  protected readonly inviting = signal(false);
  protected readonly editing = signal<Helper | null | undefined>(undefined);
  protected readonly name = signal('');
  protected readonly relationship = signal('');
  protected readonly notes = signal('');
  protected readonly all = this.store.live(() =>
    this.api.get<Preparations>(`${this.store.path}/preparations`),
  );

  protected rolesOf(page: Preparations, id: string): Preparations['roles'] {
    return page.roles.filter((role) => role.person_id === id);
  }

  protected open(person: Helper | null): void {
    this.name.set(person?.name ?? '');
    this.relationship.set(person?.relationship ?? '');
    this.notes.set(person?.notes ?? '');
    this.editing.set(person);
  }

  protected async save(): Promise<void> {
    const body = { name: this.name(), relationship: this.relationship(), notes: this.notes() };
    const person = this.editing();
    const path = `${this.store.path}/people`;
    await this.sender.run(async () => {
      this.all.value.set(
        person
          ? await this.api.put<Preparations>(`${path}/${person.id}`, body)
          : await this.api.post<Preparations>(path, body),
      );
      this.editing.set(undefined);
    });
  }

  protected async forget(person: Helper): Promise<void> {
    await this.sender.run(async () => {
      this.all.value.set(await this.api.delete<Preparations>(`${this.store.path}/people/${person.id}`));
      this.editing.set(undefined);
    });
  }

  private async act(
    question: Question | null,
    action: () => Promise<unknown>,
    done: string,
  ): Promise<boolean> {
    if (question && !(await this.notices.ask(question))) return false;
    const worked = await this.sender.run(action);
    if (worked) this.notices.say(done);
    return worked;
  }

  protected async change(person: Person): Promise<void> {
    const role = person.role === 'coordinator' ? 'contributor' : 'coordinator';
    const question =
      role === 'coordinator'
        ? {
            title: `Make ${person.display_name} a coordinator?`,
            text: "They'll see every guest's details, and can approve and share invitations.",
            action: 'Make coordinator',
          }
        : null;
    const path = `${this.store.path}/members/${person.user_id}/role`;
    if (await this.act(question, () => this.api.put(path, { role }), 'Saved.'))
      await this.store.people.reload();
  }

  protected async handOver(person: Person): Promise<void> {
    const question = {
      title: `Hand the wedding over to ${person.display_name}?`,
      text: "They'll become the organiser, and you'll become a coordinator.",
      action: 'Hand over',
    };
    const body = { user_id: person.user_id };
    if (await this.act(question, () => this.api.post(`${this.store.path}/handover`, body), 'Handed over.')) {
      await Promise.all([this.store.people.reload(), this.store.wedding.reload()]);
    }
  }

  protected async remove(person: Person): Promise<void> {
    const question = {
      title: `Remove ${person.display_name}?`,
      text: 'They lose access at once. What they added stays.',
      action: 'Remove',
      danger: true,
    };
    const path = `${this.store.path}/members/${person.user_id}`;
    if (await this.act(question, () => this.api.delete(path), 'Removed.')) await this.store.people.reload();
  }

  protected async leave(): Promise<void> {
    const question = {
      title: 'Leave this wedding?',
      text: 'You lose access at once. What you added stays.',
      action: 'Leave',
      danger: true,
    };
    if (await this.act(question, () => this.api.post(`${this.store.path}/leave`), 'You have left.')) {
      await this.router.navigate(['/weddings']);
    }
  }
}
