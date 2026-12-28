import { Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { Api } from '../../core/api';
import { ago } from '../../core/dates';
import type { EventPage } from '../../core/models';
import { Sender } from '../../core/form';
import { Sticker } from '../../shared/sticker';
import { Waiting } from '../../shared/waiting';
import { WeddingStore } from './wedding-store';

/** Who did what in the wedding, newest first. */
@Component({
  selector: 'app-activity',
  imports: [FormsModule, Sticker, Waiting],
  template: `
    <section class="card stack">
      <h2 class="titled"><app-sticker name="chat" /> Latest in the family</h2>
      @if (!few() && store.plans()) {
        <form class="flex flex-wrap items-end gap-3" (ngSubmit)="announce()">
          <label class="field min-w-0 flex-1 basis-56">
            Tell everyone who is planning
            <input class="input" name="news" maxlength="280" [(ngModel)]="news" />
          </label>
          <button class="button" [disabled]="sender.busy() || !news().trim()">Send</button>
        </form>
      }
      @if (sender.error(); as error) {
        <p class="problem" role="alert">{{ error }}</p>
      }
      @if (latest.value(); as page) {
        <ul class="stack gap-3">
          @for (event of shown(page.events); track event.id) {
            <li>
              <strong>{{ event.actor_name }}</strong> <span class="break-words"> {{ event.text }}</span>
              <span class="block text-sm text-muted">{{ ago(event.created_at) }}</span>
            </li>
          }
        </ul>
        @if (!few() && (older()?.next_before ?? (older() ? null : page.next_before)); as before) {
          <button
            type="button"
            class="button button-small self-start"
            [disabled]="sender.busy()"
            (click)="more(before)"
          >
            Show older
          </button>
        }
      } @else {
        <app-waiting [on]="latest" />
      }
    </section>
  `,
})
export class Activity {
  /** Show only this many, without a way to see more. */
  readonly few = input(0);
  private readonly api = inject(Api);
  protected readonly store = inject(WeddingStore);
  protected readonly ago = ago;
  protected readonly sender = new Sender();
  protected readonly news = signal('');
  protected readonly older = signal<EventPage | null>(null);
  protected readonly latest = this.store.live(() => this.api.get<EventPage>(`${this.store.path}/activity`));

  protected shown(events: EventPage['events']): EventPage['events'] {
    const all = [...events, ...(this.older()?.events ?? [])];
    return this.few() ? all.slice(0, this.few()) : all;
  }

  protected async announce(): Promise<void> {
    const body = { text: this.news() };
    if (await this.sender.run(() => this.api.post(`${this.store.path}/announcements`, body))) {
      this.news.set('');
      await this.latest.reload();
    }
  }

  protected async more(before: number): Promise<void> {
    await this.sender.run(async () => {
      const page = await this.api.get<EventPage>(`${this.store.path}/activity?before=${before}`);
      this.older.update((known) => ({ ...page, events: [...(known?.events ?? []), ...page.events] }));
    });
  }
}
