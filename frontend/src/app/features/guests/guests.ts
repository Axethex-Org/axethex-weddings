import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { Api } from '../../core/api';
import { dayOf } from '../../core/dates';
import { Sender } from '../../core/form';
import type {
  Calendar,
  GuestCounts,
  GuestGroup,
  GuestList,
  Household,
  Invitation,
  Totals,
} from '../../core/models';
import { Notices } from '../../core/notices';
import { saveFile } from '../../core/save-file';
import { Empty } from '../../shared/empty';
import { Icon } from '../../shared/icon';
import { PageHeading } from '../../shared/page-heading';
import { Waiting } from '../../shared/waiting';
import { WeddingStore } from '../wedding/wedding-store';
import { EnterReply } from './enter-reply';
import { GroupForm } from './group-form';
import { HouseholdForm } from './household-form';
import { ImportGuests } from './import-guests';
import { ReplyTotals } from './reply-totals';
import { ShareHousehold } from './share-household';

const STATUSES = {
  not_shared: ['Not shared', 'bg-marigold-soft'],
  shared: ['Shared', 'bg-primary-soft'],
  replied: ['Replied', 'bg-leaf-soft'],
} as const;
const SHOWN = 50;

/** The guest list, the replies, and sharing each invitation. Contributors see only totals. */
@Component({
  selector: 'app-guests',
  imports: [
    Empty,
    EnterReply,
    FormsModule,
    GroupForm,
    HouseholdForm,
    Icon,
    ImportGuests,
    PageHeading,
    ReplyTotals,
    RouterLink,
    ShareHousehold,
    Waiting,
  ],
  template: `
    @if (!store.wedding.value()) {
      <app-waiting [on]="store.wedding" />
    } @else {
      <div class="stack gap-6">
        <app-page-heading sticker="flower" heading="Guests" [lead]="lead()">
          @if (store.plans()) {
            <div class="row gap-2">
              <button type="button" class="button" (click)="importing.set(true)">Add from a file</button>
              <button type="button" class="button button-main" (click)="editing.set(null)">
                <app-icon name="add" /> Add household
              </button>
            </div>
          }
        </app-page-heading>
        @if (totals.value(); as page) {
          <app-reply-totals [totals]="page" />
        } @else {
          <app-waiting [on]="totals" />
        }
        @if (!store.plans()) {
          <p class="hint">Only the organiser and coordinators can see names, numbers and replies.</p>
        } @else if (guests.value(); as list) {
          @if (list.households.length) {
            <section
              class="rounded-card p-5"
              [class]="approved() ? 'bg-leaf-soft' : 'bg-marigold-soft'"
              aria-labelledby="sharing"
            >
              <div class="row justify-between">
                <div>
                  <h2 id="sharing">
                    {{ toShare().length ? toShare().length + ' to share' : 'Everyone has been shared with' }}
                  </h2>
                  <p>
                    {{
                      approved()
                        ? 'You send each one from your own WhatsApp. Each household gets its own link.'
                        : 'Approve the invitation first. Then you can share it.'
                    }}
                  </p>
                </div>
                @if (!approved()) {
                  <a routerLink="../invitations" class="button button-main">Go to the invitation</a>
                } @else if (toShare()[0]; as next) {
                  <button type="button" class="button button-main" (click)="sharing.set(next)">
                    <app-icon name="send" /> Share with the next household
                  </button>
                }
              </div>
            </section>
          }
          <section class="stack" aria-labelledby="groups">
            <div class="row justify-between">
              <div>
                <h2 id="groups" class="text-2xl">Groups</h2>
                <p class="hint">Choose events once for everyone in a group.</p>
              </div>
              <button type="button" class="button button-small" (click)="grouping.set(null)">
                <app-icon name="add" /> Add group
              </button>
            </div>
            <div class="flex flex-wrap gap-2">
              @for (group of list.groups; track group.id) {
                <button
                  type="button"
                  class="card card-link p-3 text-left sm:p-4"
                  (click)="grouping.set(group)"
                >
                  <strong class="block break-words">{{ group.name }}</strong>
                  <span class="text-sm text-muted">{{ titles(group.event_ids) || 'No events chosen' }}</span>
                </button>
              }
            </div>
          </section>
          <section class="stack" aria-labelledby="households">
            <div class="row items-end justify-between">
              <h2 id="households" class="text-2xl">Households</h2>
              @if (list.households.length) {
                <button
                  type="button"
                  class="button button-small"
                  [disabled]="sender.busy()"
                  (click)="download()"
                >
                  <app-icon name="download" /> Download list
                </button>
              }
            </div>
            @if (list.households.length) {
              <div class="grid gap-3 sm:grid-cols-3">
                <label class="field"
                  >Find <input class="input" type="search" name="find" [(ngModel)]="find"
                /></label>
                <label class="field">
                  Group
                  <select class="input" name="group" [(ngModel)]="inGroup">
                    <option value="">Every group</option>
                    @for (group of list.groups; track group.id) {
                      <option [value]="group.id">{{ group.name }}</option>
                    }
                  </select>
                </label>
                <label class="field">
                  Status
                  <select class="input" name="status" [(ngModel)]="status">
                    <option value="">Any status</option>
                    <option value="not_shared">Not shared</option>
                    <option value="shared">Shared, no reply yet</option>
                    <option value="replied">Replied</option>
                    <option value="out_of_date">Sent older details</option>
                  </select>
                </label>
              </div>
            }
            @if (sender.error(); as error) {
              <p class="problem" role="alert">{{ error }}</p>
            }
            <ul class="stack gap-3">
              @for (each of found().slice(0, showing()); track each.id) {
                <li class="card stack gap-3 p-4 sm:p-5">
                  <div class="row justify-between">
                    <div class="min-w-0">
                      <h3 class="text-lg break-words">{{ each.name }}</h3>
                      <p class="text-sm text-muted">
                        {{ size(each) }} · {{ titles(each.event_ids) || 'No events chosen' }}
                      </p>
                    </div>
                    <div class="flex flex-wrap gap-1.5">
                      <span class="badge" [class]="statuses[each.status][1]"
                        >{{ statuses[each.status][0]
                        }}{{ each.shared_at ? ' ' + dayOf(each.shared_at) : '' }}</span
                      >
                      @if (each.out_of_date) {
                        <span class="badge bg-coral-soft">Has older details</span>
                      }
                      @if (!each.link_on) {
                        <span class="badge">Link off</span>
                      }
                      @if (each.no_more_messages) {
                        <span class="badge">No more messages</span>
                      }
                    </div>
                  </div>
                  @if (each.reply; as reply) {
                    <div class="rounded-xl bg-ivory p-3 text-sm">
                      <ul>
                        @for (answer of reply.answers; track answer.event_id) {
                          <li>
                            {{ titles([answer.event_id]) }}: <strong>{{ said(answer) }}</strong>
                          </li>
                        }
                      </ul>
                      @if (reply.dietary) {
                        <p class="break-words">Food: {{ reply.dietary }}</p>
                      }
                      @if (reply.access_needs) {
                        <p class="break-words">To make it easier: {{ reply.access_needs }}</p>
                      }
                      @if (reply.note) {
                        <p class="break-words whitespace-pre-line">“{{ reply.note }}”</p>
                      }
                      @if (reply.entered_by) {
                        <p class="text-muted">Typed in by {{ store.who(reply.entered_by) }}</p>
                      }
                    </div>
                  }
                  <div class="row gap-2">
                    @if (approved() && each.link_on && !each.no_more_messages) {
                      <button type="button" class="button button-small" (click)="sharing.set(each)">
                        <app-icon name="send" /> Share<span class="sr-only"> with {{ each.name }}</span>
                      </button>
                    }
                    <button
                      type="button"
                      class="button button-small"
                      [disabled]="!each.event_ids.length"
                      (click)="replying.set(each)"
                    >
                      {{ each.reply ? 'Change reply' : 'Enter reply'
                      }}<span class="sr-only"> of {{ each.name }}</span>
                    </button>
                    <button type="button" class="button button-small" (click)="editing.set(each)">
                      Change<span class="sr-only"> {{ each.name }}</span>
                    </button>
                    <details class="w-full text-sm">
                      <summary class="link inline-block py-2">
                        Link options<span class="sr-only"> for {{ each.name }}</span>
                      </summary>
                      <div class="row mt-1 gap-2">
                        <button
                          type="button"
                          class="button button-small"
                          [disabled]="sender.busy()"
                          (click)="replaceLink(each)"
                        >
                          Make a new link
                        </button>
                        @if (each.link_on) {
                          <button
                            type="button"
                            class="button button-small"
                            [disabled]="sender.busy()"
                            (click)="turnOff(each)"
                          >
                            Turn link off
                          </button>
                        }
                        @if (each.shared_at) {
                          <button
                            type="button"
                            class="button button-small"
                            [disabled]="sender.busy()"
                            (click)="unmark(each)"
                          >
                            I didn't send it
                          </button>
                        }
                      </div>
                    </details>
                  </div>
                </li>
              }
            </ul>
            @if (!list.households.length) {
              <app-empty sticker="envelope">
                Add each household once. You only need a name and how many people.
              </app-empty>
            } @else if (!found().length) {
              <p>No households match.</p>
            } @else if (found().length > showing()) {
              <button type="button" class="button self-center" (click)="showing.set(showing() + 50)">
                Show more ({{ found().length - showing() }} left)
              </button>
            }
          </section>
          @if (store.organises() && list.households.length) {
            <button
              type="button"
              class="button button-danger self-start"
              [disabled]="sender.busy()"
              (click)="eraseList()"
            >
              Delete the guest list
            </button>
          }
          @if (editing() !== undefined) {
            <app-household-form
              [household]="editing() ?? null"
              [guests]="list"
              [events]="events()"
              (saved)="take($event)"
              (closed)="editing.set(undefined)"
            />
          }
          @if (grouping() !== undefined) {
            <app-group-form
              [group]="grouping() ?? null"
              [events]="events()"
              (saved)="take($event)"
              (closed)="grouping.set(undefined)"
            />
          }
          @if (importing()) {
            <app-import-guests (saved)="take($event)" (closed)="importing.set(false)" />
          }
          @if (sharing(); as each) {
            <app-share-household [household]="each" (shared)="next($event)" (closed)="sharing.set(null)" />
          }
          @if (replying(); as each) {
            <app-enter-reply
              [household]="each"
              [events]="events()"
              (saved)="refresh()"
              (closed)="replying.set(null)"
            />
          }
        } @else {
          <app-waiting [on]="guests" />
        }
      </div>
    }
  `,
})
export class GuestsPage {
  private readonly api = inject(Api);
  private readonly notices = inject(Notices);
  protected readonly store = inject(WeddingStore);
  protected readonly statuses = STATUSES;
  protected readonly dayOf = dayOf;
  protected readonly sender = new Sender();
  private readonly path = `${this.store.path}/guests`;
  private readonly count = this.store.live(() => this.api.get<GuestCounts>(`${this.path}/count`));
  protected readonly totals = this.store.live(() =>
    this.api.get<Totals>(`${this.store.path}/replies/totals`),
  );
  protected readonly guests = this.store.live(() =>
    this.ifPlanning(() => this.api.get<GuestList>(this.path)),
  );
  private readonly invitation = this.store.live(() =>
    this.ifPlanning(() => this.api.get<Invitation>(`${this.store.path}/invitation`)),
  );
  private readonly calendar = this.store.live(() => this.api.get<Calendar>(`${this.store.path}/calendar`));
  protected readonly events = computed(() => this.calendar.value()?.events ?? []);
  protected readonly approved = computed(() => this.invitation.value()?.status === 'approved');
  protected readonly find = signal('');
  protected readonly inGroup = signal('');
  protected readonly status = signal('');
  protected readonly showing = signal(SHOWN);
  protected readonly editing = signal<Household | null | undefined>(undefined);
  protected readonly grouping = signal<GuestGroup | null | undefined>(undefined);
  protected readonly importing = signal(false);
  protected readonly sharing = signal<Household | null>(null);
  protected readonly replying = signal<Household | null>(null);
  protected readonly toShare = computed(() => waiting(this.guests.value()));
  protected readonly lead = computed(() => {
    const count = this.count.value();
    if (!count?.households) return '';
    const people = count.adults + count.children;
    return `${people} ${people === 1 ? 'person' : 'people'} in ${count.households} ${count.households === 1 ? 'household' : 'households'}`;
  });
  protected readonly found = computed(() => {
    const words = this.find().trim().toLocaleLowerCase();
    const status = this.status();
    return (this.guests.value()?.households ?? []).filter(
      (each) =>
        each.name.toLocaleLowerCase().includes(words) &&
        (!this.inGroup() || each.group_id === this.inGroup()) &&
        (!status || (status === 'out_of_date' ? each.out_of_date : each.status === status)),
    );
  });

  /** The role arrives with the wedding, and the guest list is only for those who plan. */
  private async ifPlanning<T>(fetch: () => Promise<T>): Promise<T | undefined> {
    if (!this.store.wedding.value()) await this.store.wedding.reload();
    return this.store.plans() ? fetch() : undefined;
  }

  protected titles(ids: string[]): string {
    return this.events()
      .filter((event) => ids.includes(event.id))
      .map((event) => event.title)
      .join(', ');
  }

  protected size(each: Household): string {
    const adults = `${each.adults} ${each.adults === 1 ? 'adult' : 'adults'}`;
    if (!each.children) return adults;
    return `${adults}, ${each.children} ${each.children === 1 ? 'child' : 'children'}`;
  }

  protected said(answer: { answer: string; attending: number }): string {
    if (answer.answer === 'yes') return `Yes, ${answer.attending}`;
    return answer.answer === 'no' ? 'No' : 'Not sure yet';
  }

  protected take(list: GuestList): void {
    this.guests.value.set(list);
    void this.refresh();
  }

  protected async refresh(): Promise<void> {
    await Promise.all([this.guests, this.invitation, this.totals, this.count].map((each) => each.reload()));
  }

  /** After sharing with one household, offer the next. */
  protected next(list: GuestList): void {
    this.guests.value.set(list);
    const next = waiting(list)[0];
    this.sharing.set(next ?? null);
    this.notices.say(next ? 'Marked as shared. Here is the next one.' : "Marked as shared. That's everyone.");
  }

  private async send(action: () => Promise<GuestList>, done: string): Promise<void> {
    if (await this.sender.run(async () => this.take(await action()))) this.notices.say(done);
  }

  protected async replaceLink(each: Household): Promise<void> {
    const sure = await this.notices.ask({
      title: `Make a new link for ${each.name}?`,
      text: "The old link stops working at once, and you'll need to share the new one. Their reply stays.",
      action: 'Make a new link',
    });
    if (sure)
      await this.send(
        () => this.api.post<GuestList>(`${this.path}/${each.id}/link/replace`),
        'New link made.',
      );
  }

  protected async turnOff(each: Household): Promise<void> {
    const sure = await this.notices.ask({
      title: `Turn off the link for ${each.name}?`,
      text: "They won't be able to open the invitation or change their reply.",
      action: 'Turn link off',
      danger: true,
    });
    if (sure)
      await this.send(() => this.api.delete<GuestList>(`${this.path}/${each.id}/link`), 'Link turned off.');
  }

  protected async unmark(each: Household): Promise<void> {
    await this.send(() => this.api.delete<GuestList>(`${this.path}/${each.id}/shared`), 'Mark removed.');
  }

  protected async eraseList(): Promise<void> {
    const sure = await this.notices.ask({
      title: 'Delete the whole guest list?',
      text: "Every household and reply is deleted for everyone, and their links stop working. This can't be undone.",
      action: 'Delete guest list',
      danger: true,
    });
    if (sure && (await this.sender.run(() => this.api.delete(this.path)))) await this.refresh();
  }

  protected async download(): Promise<void> {
    const sure = await this.notices.ask({
      title: 'Download the guest list?',
      text: "The file has names, phone numbers and replies. Keep it somewhere private, and delete it when you're done.",
      action: 'Download',
    });
    if (!sure) return;
    await this.sender.run(async () => {
      const file = await this.api.post<{ name: string; text: string }>(`${this.path}/export`);
      saveFile(file.name, file.text, 'text/csv');
    });
  }
}

/** The households that can be sent an invitation and haven't been. */
function waiting(list: GuestList | undefined): Household[] {
  return (list?.households ?? []).filter(
    (each) => each.status === 'not_shared' && each.link_on && !each.no_more_messages,
  );
}
