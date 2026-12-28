import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { Api } from '../../core/api';
import { Sender } from '../../core/form';
import type { Ceremony, Review, TraditionContext, Traditions } from '../../core/models';
import { Empty } from '../../shared/empty';
import { Icon } from '../../shared/icon';
import { PageHeading } from '../../shared/page-heading';
import { Sticker } from '../../shared/sticker';
import { Waiting } from '../../shared/waiting';
import { Guide } from '../wedding/guide';
import { WeddingStore } from '../wedding/wedding-store';
import { AskElder } from './ask-elder';
import { CeremonyCard } from './ceremony-card';
import { ContextForm } from './context-form';
import { Explore } from './explore';

type Side = 'one' | 'two';

/** The family's traditions: what it says, what AI suggests, and what elders add. */
@Component({
  selector: 'app-traditions',
  imports: [
    AskElder,
    CeremonyCard,
    ContextForm,
    Empty,
    Explore,
    FormsModule,
    Icon,
    PageHeading,
    Sticker,
    Waiting,
  ],
  providers: [Guide],
  template: `
    <div class="stack gap-6">
      <app-page-heading
        sticker="lamp"
        heading="Traditions"
        lead="Suggestions come from AI. Your family has the last word."
      >
        @if (store.plans() && included().length) {
          <button type="button" class="button" (click)="asking.set(true)">
            <app-sticker name="elder" size="size-6" /> Ask an elder
          </button>
        }
      </app-page-heading>
      @if (context.value(); as sides) {
        <section aria-labelledby="sides">
          <h2 id="sides" class="mb-3">What each side has told us</h2>
          <div class="grid gap-4 md:grid-cols-2">
            @for (side of both; track side) {
              <div class="card flex flex-col items-start gap-3">
                <h3 class="text-lg">{{ name(side) }}'s side</h3>
                @if (told(sides[side]); as words) {
                  <p class="break-words">{{ words }}</p>
                } @else {
                  <p class="text-muted">
                    Nothing yet. Even a district or one custom you remember makes suggestions fit better.
                  </p>
                }
                @if (store.plans()) {
                  <button type="button" class="button button-small mt-auto" (click)="editing.set(side)">
                    <app-icon name="edit" /> {{ told(sides[side]) ? 'Change' : 'Tell us'
                    }}<span class="sr-only"> about {{ name(side) }}'s side</span>
                  </button>
                }
              </div>
            }
          </div>
        </section>
      }
      @if (ceremonies.value(); as all) {
        @if (store.plans()) {
          <app-explore [known]="all" (changed)="reload()" />
        }
        @if (questions().length) {
          <section class="ask rounded-card p-5" aria-labelledby="questions">
            <h2 id="questions" class="titled">
              <app-sticker name="question" /> Questions to ask ({{ questions().length }})
            </h2>
            <ul class="mt-3 grid gap-2 md:grid-cols-2">
              @for (each of questions(); track each.id) {
                <li class="rounded-xl bg-surface p-3">
                  <span class="block text-sm text-muted">{{ each.ceremony }}</span> {{ each.question }}
                </li>
              }
            </ul>
          </section>
        }
        <section class="stack" aria-labelledby="ours">
          <h2 id="ours" class="text-2xl">Your ceremonies</h2>
          @for (each of included(); track each.id) {
            <app-ceremony-card
              [ceremony]="each"
              [reviews]="reviews.value() ?? []"
              [others]="besides(each)"
              (changed)="reload()"
            />
          } @empty {
            <app-empty sticker="flower">
              Nothing here yet. {{ store.plans() ? 'Ask for suggestions, or add a ceremony you know.' : '' }}
            </app-empty>
          }
          @if (store.plans()) {
            <form class="card flex flex-wrap items-end gap-3" (ngSubmit)="add()">
              <label class="field min-w-0 flex-1 basis-56">
                Add a ceremony yourself
                <input class="input" name="name" maxlength="120" [(ngModel)]="newName" />
              </label>
              <button class="button" [disabled]="sender.busy() || !newName().trim()">
                <app-icon name="add" /> Add
              </button>
            </form>
          }
          @if (sender.error(); as error) {
            <p class="problem" role="alert">{{ error }}</p>
          }
        </section>
        @if (skipped().length) {
          <details class="card">
            <summary class="font-semibold">Set aside ({{ skipped().length }})</summary>
            <ul class="stack mt-3 gap-2">
              @for (each of skipped(); track each.id) {
                <li class="flex items-center justify-between gap-3">
                  <span class="break-words">{{ each.name }}</span>
                  @if (store.plans()) {
                    <button type="button" class="button button-small" (click)="include(each)">
                      Bring back<span class="sr-only"> {{ each.name }}</span>
                    </button>
                  }
                </li>
              }
            </ul>
          </details>
        }
      } @else {
        <app-waiting [on]="ceremonies" />
      }
    </div>
    @if (editing(); as side) {
      @if (context.value(); as sides) {
        <app-context-form
          [side]="side"
          [name]="name(side)"
          [context]="sides[side]"
          (saved)="context.value.set($event)"
          (closed)="editing.set(null)"
        />
      }
    }
    @if (asking()) {
      <app-ask-elder [ceremonies]="included()" (closed)="asking.set(false)" />
    }
  `,
})
export class TraditionsPage {
  private readonly api = inject(Api);
  protected readonly store = inject(WeddingStore);
  protected readonly both: readonly Side[] = ['one', 'two'];
  protected readonly sender = new Sender();
  protected readonly context = this.store.live(() =>
    this.api.get<Required<Traditions>>(`${this.store.path}/traditions`),
  );
  protected readonly ceremonies = this.store.live(() =>
    this.api.get<Ceremony[]>(`${this.store.path}/ceremonies`),
  );
  protected readonly reviews = this.store.live(() => this.api.get<Review[]>(`${this.store.path}/reviews`));
  protected readonly editing = signal<Side | null>(null);
  protected readonly asking = signal(false);
  protected readonly newName = signal('');
  protected readonly included = computed(() =>
    (this.ceremonies.value() ?? []).filter((each) => each.status === 'included'),
  );
  protected readonly skipped = computed(() =>
    (this.ceremonies.value() ?? []).filter((each) => each.status === 'skipped'),
  );
  protected readonly questions = computed(() =>
    this.included().flatMap((each) =>
      each.details
        .filter((detail) => detail.state === 'to_confirm')
        .map((detail) => ({ id: detail.id, ceremony: each.name, question: detail.question })),
    ),
  );

  protected besides(ceremony: Ceremony): Ceremony[] {
    return this.included().filter((each) => each.id !== ceremony.id);
  }

  protected name(side: Side): string {
    const wedding = this.store.wedding.value();
    return (side === 'one' ? wedding?.partner_one : wedding?.partner_two) ?? '';
  }

  protected told(side: TraditionContext): string {
    const place = [side.town, side.district, side.state, side.country].filter(Boolean).join(', ');
    const known = side.known_ceremonies.length ? `Knows: ${side.known_ceremonies.join(', ')}` : '';
    return [place, side.tradition, side.languages, known, side.customs].filter(Boolean).join(' · ');
  }

  protected async reload(): Promise<void> {
    await Promise.all([this.ceremonies.reload(), this.reviews.reload()]);
  }

  protected async add(): Promise<void> {
    const name = this.newName().trim();
    if (await this.sender.run(() => this.api.post(`${this.store.path}/ceremonies`, { name }))) {
      this.newName.set('');
      await this.reload();
    }
  }

  protected async include(each: Ceremony): Promise<void> {
    const { name, other_names, side, version } = each;
    const body = { name, other_names, side, version, status: 'included' };
    await this.sender.run(() => this.api.put(`${this.store.path}/ceremonies/${each.id}`, body));
    await this.reload();
  }
}
