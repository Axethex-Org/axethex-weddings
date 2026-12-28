import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { Api } from '../../core/api';
import { Sender } from '../../core/form';
import type { Ceremony, CeremonyItem, CeremonyRole, Preparations } from '../../core/models';
import { Icon } from '../../shared/icon';
import { Sticker } from '../../shared/sticker';
import { WeddingStore } from '../wedding/wedding-store';

/** Who takes part in a ceremony and what it needs. Suggestions wait to be added. */
@Component({
  selector: 'app-ceremony-needs',
  imports: [FormsModule, Icon, Sticker],
  host: { class: 'card stack' },
  template: `
    <h3 class="titled text-lg"><app-sticker name="lamp" /> {{ ceremony().name }}</h3>
    <div class="grid items-start gap-5 md:grid-cols-2">
      <section class="stack gap-3">
        <h4 class="font-display font-extrabold">Who does what</h4>
        <ul class="stack gap-2">
          @for (role of roles(); track role.id) {
            <li
              class="flex flex-wrap items-center gap-2 rounded-xl p-3"
              [class]="
                role.status === 'confirmed'
                  ? 'bg-leaf-soft'
                  : 'border-2 border-dashed border-marigold bg-surface'
              "
            >
              <span class="min-w-32 flex-1 break-words">
                <strong class="block">{{ role.role }}</strong>
                <span class="text-sm">
                  {{
                    role.status === 'confirmed'
                      ? 'Confirmed: ' + person(role)
                      : role.person_id
                        ? 'Perhaps ' + person(role)
                        : 'Nobody chosen yet'
                  }}
                </span>
              </span>
              @if (store.plans()) {
                <select
                  class="input min-h-9 w-auto max-w-44 py-1 text-sm"
                  [attr.aria-label]="'Who takes the role ' + role.role"
                  [ngModel]="role.person_id ?? ''"
                  (ngModelChange)="set(role, { person_id: $event || null, status: 'possible' })"
                >
                  <option value="">Choose…</option>
                  @for (each of all().people; track each.id) {
                    <option [value]="each.id">{{ each.name }}</option>
                  }
                </select>
                @if (role.status !== 'confirmed' && role.person_id) {
                  <button
                    type="button"
                    class="button button-small"
                    [disabled]="sender.busy()"
                    (click)="set(role, { status: 'confirmed' })"
                  >
                    Confirm<span class="sr-only"> {{ role.role }}</span>
                  </button>
                }
                <button
                  type="button"
                  class="button-icon"
                  [attr.aria-label]="'Remove the role ' + role.role"
                  (click)="remove('roles', role.id)"
                >
                  <app-icon name="bin" />
                </button>
              }
            </li>
          } @empty {
            <li class="text-sm text-muted">No roles yet.</li>
          }
        </ul>
        @if (store.plans()) {
          @if (ideas('roles').length) {
            <div class="flex flex-wrap gap-2">
              @for (idea of ideas('roles'); track idea) {
                <button
                  type="button"
                  class="badge min-h-9 bg-marigold-soft px-3 text-sm hover:bg-marigold"
                  [disabled]="sender.busy()"
                  (click)="addRole(idea)"
                >
                  <app-icon name="add" /> {{ idea }}
                </button>
              }
            </div>
          }
          <form class="flex gap-2" (ngSubmit)="addRole(newRole())">
            <input
              class="input"
              name="role"
              maxlength="120"
              [attr.aria-label]="'New role for ' + ceremony().name"
              placeholder="Another role"
              [(ngModel)]="newRole"
            />
            <button class="button" [disabled]="sender.busy() || !newRole().trim()">Add</button>
          </form>
        }
      </section>
      <section class="stack gap-3">
        <h4 class="font-display font-extrabold">What it needs</h4>
        <ul class="stack gap-1">
          @for (item of items(); track item.id) {
            <li class="flex items-center gap-2">
              <label class="choice min-w-0 flex-1 items-center rounded-xl px-2 py-1.5 hover:bg-ivory">
                <input type="checkbox" class="mt-0!" [checked]="item.done" (change)="tick(item)" />
                <span class="break-words" [class.text-muted]="item.done" [class.line-through]="item.done">{{
                  item.title
                }}</span>
              </label>
              <button
                type="button"
                class="button-icon"
                [attr.aria-label]="'Remove ' + item.title"
                (click)="remove('items', item.id)"
              >
                <app-icon name="bin" />
              </button>
            </li>
          } @empty {
            <li class="text-sm text-muted">Nothing on the list yet.</li>
          }
        </ul>
        @if (ideas('items').length) {
          <div class="flex flex-wrap gap-2">
            @for (idea of ideas('items'); track idea) {
              <button
                type="button"
                class="badge min-h-9 bg-marigold-soft px-3 text-sm hover:bg-marigold"
                [disabled]="sender.busy()"
                (click)="addItem(idea)"
              >
                <app-icon name="add" /> {{ idea }}
              </button>
            }
          </div>
        }
        <form class="flex gap-2" (ngSubmit)="addItem(newItem())">
          <input
            class="input"
            name="item"
            maxlength="120"
            [attr.aria-label]="'Something ' + ceremony().name + ' needs'"
            placeholder="Something it needs"
            [(ngModel)]="newItem"
          />
          <button class="button" [disabled]="sender.busy() || !newItem().trim()">Add</button>
        </form>
      </section>
    </div>
    @if (hasIdeas()) {
      <p class="hint">Orange labels are suggestions. Add the ones that fit, and ignore the rest.</p>
    }
    @if (sender.error(); as error) {
      <p class="problem" role="alert">{{ error }}</p>
    }
  `,
})
export class CeremonyNeeds {
  readonly ceremony = input.required<Ceremony>();
  readonly all = input.required<Preparations>();
  readonly changed = output<Preparations>();
  private readonly api = inject(Api);
  protected readonly store = inject(WeddingStore);
  protected readonly sender = new Sender();
  protected readonly newRole = signal('');
  protected readonly newItem = signal('');
  protected readonly roles = computed(() =>
    this.all().roles.filter((each) => each.ceremony_id === this.ceremony().id),
  );
  protected readonly items = computed(() =>
    this.all().items.filter((each) => each.ceremony_id === this.ceremony().id),
  );
  protected readonly hasIdeas = computed(() => this.ideas('roles').length + this.ideas('items').length > 0);

  /** What the ceremony's details suggest and the family hasn't added. */
  protected ideas(kind: 'roles' | 'items'): string[] {
    const kinds = kind === 'roles' ? ['roles'] : ['materials', 'preparations'];
    const there =
      kind === 'roles' ? this.roles().map((each) => each.role) : this.items().map((each) => each.title);
    const known = new Set(there.map((each) => each.toLocaleLowerCase()));
    return this.ceremony()
      .details.filter((detail) => kinds.includes(detail.kind))
      .flatMap((detail) => detail.items)
      .filter((each, index, all) => !known.has(each.toLocaleLowerCase()) && all.indexOf(each) === index);
  }

  protected person(role: CeremonyRole): string {
    return this.all().people.find((each) => each.id === role.person_id)?.name ?? '';
  }

  private async send(action: () => Promise<Preparations>): Promise<boolean> {
    return this.sender.run(async () => this.changed.emit(await action()));
  }

  protected async addRole(role: string): Promise<void> {
    const body = { ceremony_id: this.ceremony().id, role };
    if (await this.send(() => this.api.post(`${this.store.path}/roles`, body))) this.newRole.set('');
  }

  protected async addItem(title: string): Promise<void> {
    const body = { ceremony_id: this.ceremony().id, title };
    if (await this.send(() => this.api.post(`${this.store.path}/items`, body))) this.newItem.set('');
  }

  protected async set(role: CeremonyRole, change: Partial<CeremonyRole>): Promise<void> {
    const body = { role: role.role, person_id: role.person_id, status: role.status, ...change };
    await this.send(() => this.api.put(`${this.store.path}/roles/${role.id}`, body));
  }

  protected async tick(item: CeremonyItem): Promise<void> {
    const body = { title: item.title, done: !item.done };
    await this.send(() => this.api.put(`${this.store.path}/items/${item.id}`, body));
  }

  protected async remove(what: 'roles' | 'items', id: string): Promise<void> {
    await this.send(() => this.api.delete<Preparations>(`${this.store.path}/${what}/${id}`));
  }
}
