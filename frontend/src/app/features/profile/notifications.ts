import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Api } from '../../core/api';
import { ago } from '../../core/dates';
import { load } from '../../core/loaded';
import type { MutedKinds, NotificationPage } from '../../core/models';
import { Sender } from '../../core/form';
import { Empty } from '../../shared/empty';
import { PageHeading } from '../../shared/page-heading';
import { Waiting } from '../../shared/waiting';

type Kind = MutedKinds['muted'][number];

const KINDS: readonly (readonly [Kind, string])[] = [
  ['members', 'People joining and leaving'],
  ['traditions', 'What elders say about your traditions'],
  ['calendar', 'Changes to when and where'],
  ['tasks', 'Tasks given to you'],
  ['replies', 'Replies from guests'],
  ['announcements', 'Announcements'],
];

@Component({
  selector: 'app-notifications',
  imports: [Empty, PageHeading, RouterLink, Waiting],
  template: `
    <div class="grid gap-6 lg:grid-cols-[2fr_1fr]">
      <section class="stack">
        <app-page-heading sticker="bell" heading="Notifications" />
        @if (page.value(); as page) {
          <ul class="stack gap-3">
            @for (each of page.notifications; track each.id) {
              <li>
                <a
                  [routerLink]="['/weddings', each.wedding_id, each.page]"
                  class="card card-link block p-4 sm:p-4"
                  [class.border-l-8]="!each.read_at"
                  [class.border-l-rose]="!each.read_at"
                >
                  <p>
                    @if (!each.read_at) {
                      <span class="badge mr-1 bg-primary-soft">New</span>
                    }
                    <strong>{{ each.actor_name }}</strong> {{ each.text }}
                  </p>
                  <p class="text-sm text-muted">{{ each.wedding_name }} · {{ ago(each.created_at) }}</p>
                </a>
              </li>
            } @empty {
              <li>
                <app-empty sticker="bell"
                  >You're all caught up. News from your weddings will show up here.</app-empty
                >
              </li>
            }
          </ul>
        } @else {
          <app-waiting [on]="page" />
        }
      </section>
      <section class="card stack self-start">
        <h2>What to tell you about</h2>
        @if (choices.value(); as current) {
          @for (kind of kinds; track kind[0]) {
            <label class="choice">
              <input
                type="checkbox"
                [checked]="!current.muted.includes(kind[0])"
                [disabled]="sender.busy()"
                (change)="toggle(current, kind[0])"
              />
              {{ kind[1] }}
            </label>
          }
          <h3 class="border-t border-line pt-4">By email</h3>
          <label class="choice">
            <input
              type="checkbox"
              [checked]="current.email"
              [disabled]="sender.busy()"
              (change)="save({ muted: current.muted, email: !current.email })"
            />
            Email me what I've missed
          </label>
          <p class="hint">
            Announcements, tasks, replies and changes to the calendar that you haven't seen in the app. One
            email an hour at most.
          </p>
          @if (sender.error(); as error) {
            <p class="problem" role="alert">{{ error }}</p>
          }
        } @else {
          <app-waiting [on]="choices" />
        }
      </section>
    </div>
  `,
})
export class Notifications {
  private readonly api = inject(Api);
  protected readonly kinds = KINDS;
  protected readonly ago = ago;
  protected readonly sender = new Sender();
  protected readonly page = load(async () => {
    const page = await this.api.get<NotificationPage>('/notifications');
    if (page.unread) await this.api.post('/notifications/read');
    return page;
  });
  protected readonly choices = load(() => this.api.get<MutedKinds>('/notifications/preferences'));

  protected toggle({ muted, email }: MutedKinds, kind: Kind): Promise<void> {
    const wanted = muted.includes(kind) ? muted.filter((each) => each !== kind) : [...muted, kind];
    return this.save({ muted: wanted, email });
  }

  protected async save(wanted: MutedKinds): Promise<void> {
    await this.sender.run(async () => {
      this.choices.value.set(await this.api.put<MutedKinds>('/notifications/preferences', wanted));
    });
  }
}
