import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { Api } from '../../core/api';
import { Sender } from '../../core/form';
import type { Ceremony, Draft, SuggestedCeremony } from '../../core/models';
import { Notices } from '../../core/notices';
import { Icon } from '../../shared/icon';
import { Sticker } from '../../shared/sticker';
import { Guide } from '../wedding/guide';
import { GuideStatus } from '../wedding/guide-status';
import { WeddingStore } from '../wedding/wedding-store';
import { KIND_NAMES } from './kinds';

/** Ask Wedding Guide for ceremonies, and choose which of them to include. */
@Component({
  selector: 'app-explore',
  imports: [FormsModule, GuideStatus, Icon, Sticker],
  template: `
    <section class="card stack bg-marigold-soft">
      <h2 class="titled text-2xl"><app-sticker name="idea" size="size-9" /> Explore with Wedding Guide</h2>
      <form class="stack" (ngSubmit)="ask()">
        <label class="field">
          What would you like?
          <textarea
            class="input"
            rows="3"
            name="note"
            maxlength="2000"
            [(ngModel)]="note"
            placeholder="For example: keep it to two days, and include something from both sides"
          ></textarea>
        </label>
        <label class="choice text-sm">
          <input type="checkbox" name="search" [(ngModel)]="search" />
          <span>
            Search the web as well. The search service gets the place, the tradition and the ceremony names,
            and nothing else.
          </span>
        </label>
        <p class="hint">
          AI reads what your family has told us, the ceremonies below and your request. It never sees your
          guests. Please leave out people's names.
        </p>
        <div class="row">
          <button
            class="button button-main"
            [disabled]="guide.sender.busy() || draft()?.status === 'pending'"
          >
            <app-icon name="spark" /> {{ draft() ? 'Ask again' : 'Suggest ceremonies' }}
          </button>
          @if (guide.left() !== null) {
            <span class="hint">{{ guide.left() }} AI requests left</span>
          }
        </div>
      </form>
      <app-guide-status [draft]="draft()" />
    </section>
    @if (draft(); as draft) {
      @if (draft.explore; as found) {
        <section class="stack mt-5" aria-labelledby="suggested">
          <div class="row justify-between">
            <h2 id="suggested" class="text-2xl">Suggestions for your family</h2>
            <button type="button" class="button button-small" (click)="guide.clear(draft)">
              Clear suggestions
            </button>
          </div>
          @if (found.summary) {
            <p>{{ found.summary }}</p>
          }
          @if (sender.error(); as error) {
            <p class="problem" role="alert">{{ error }}</p>
          }
          <ul class="grid gap-4 md:grid-cols-2">
            @for (each of waiting(); track each.index) {
              <li class="card stack gap-3 border-marigold">
                <div>
                  <span class="badge bg-marigold">AI suggestion</span>
                  <h3 class="mt-2 text-xl break-words">{{ each.ceremony.name }}</h3>
                  @if (each.ceremony.other_names?.length) {
                    <p class="text-sm text-muted">Also called {{ each.ceremony.other_names?.join(', ') }}</p>
                  }
                </div>
                @if (each.ceremony.why) {
                  <p>{{ each.ceremony.why }}</p>
                }
                <details class="rounded-xl bg-ivory p-3">
                  <summary class="font-semibold">
                    {{ count(each.ceremony) }}
                  </summary>
                  <dl class="stack mt-3 gap-3 text-sm">
                    @for (detail of each.ceremony.details; track $index) {
                      <div class="rounded-lg p-2.5" [class]="detail.state === 'to_confirm' ? 'ask' : 'ai'">
                        <dt class="font-semibold">{{ kinds[detail.kind] }}</dt>
                        <dd>{{ detail.text || detail.question }}</dd>
                      </div>
                    }
                  </dl>
                </details>
                <div class="row mt-auto">
                  <button
                    type="button"
                    class="button button-main button-small"
                    [disabled]="sender.busy()"
                    (click)="choose(draft, each.index, true)"
                  >
                    Include<span class="sr-only"> {{ each.ceremony.name }}</span>
                  </button>
                  <button
                    type="button"
                    class="button button-small"
                    [disabled]="sender.busy()"
                    (click)="choose(draft, each.index, false)"
                  >
                    Not for us<span class="sr-only">: {{ each.ceremony.name }}</span>
                  </button>
                </div>
              </li>
            } @empty {
              <li class="card md:col-span-2">
                That's all of them. Change your request to explore something else.
              </li>
            }
          </ul>
          @if (found.questions?.length) {
            <div class="ask rounded-xl p-4">
              <h3>It would also help to know</h3>
              <ul class="mt-1 list-disc pl-5">
                @for (question of found.questions; track question) {
                  <li>{{ question }}</li>
                }
              </ul>
            </div>
          }
          @if (draft.pages?.length) {
            <details class="text-sm">
              <summary class="font-semibold">Pages the web search found</summary>
              <ul class="mt-2 list-disc pl-5">
                @for (page of draft.pages; track page.url) {
                  <li>
                    <a class="link break-words" [href]="page.url" target="_blank" rel="noopener noreferrer">{{
                      page.title
                    }}</a>
                  </li>
                }
              </ul>
            </details>
          }
        </section>
      }
    }
  `,
})
export class Explore {
  readonly known = input.required<Ceremony[]>();
  readonly changed = output<Ceremony[]>();
  private readonly api = inject(Api);
  private readonly store = inject(WeddingStore);
  private readonly notices = inject(Notices);
  protected readonly guide = inject(Guide);
  protected readonly kinds = KIND_NAMES;
  protected readonly sender = new Sender();
  protected readonly note = signal('');
  protected readonly search = signal(false);
  protected readonly draft = computed(() => this.guide.latest('explore'));
  protected readonly waiting = computed(() => {
    const draft = this.draft();
    const names = new Set(this.known().map((each) => each.name.toLocaleLowerCase()));
    return (draft?.explore?.ceremonies ?? [])
      .map((ceremony, index) => ({ ceremony, index }))
      .filter(
        ({ ceremony, index }) =>
          !draft?.decided.includes(index) && !names.has(ceremony.name.toLocaleLowerCase()),
      );
  });

  protected count(ceremony: SuggestedCeremony): string {
    const asks = ceremony.details.filter((each) => each.state === 'to_confirm').length;
    const tells = ceremony.details.length - asks;
    const say = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
    return [tells ? say(tells, 'suggestion') : '', asks ? say(asks, 'question') : '']
      .filter(Boolean)
      .join(' and ');
  }

  protected ask(): Promise<void> {
    return this.guide.ask({ kind: 'explore', note: this.note(), search: this.search() });
  }

  protected async choose(draft: Draft, index: number, include: boolean): Promise<void> {
    await this.sender.run(async () => {
      const path = `${this.store.path}/ai/drafts/${draft.id}/ceremonies`;
      this.changed.emit(await this.api.post<Ceremony[]>(path, { index, include }));
      await this.guide.look();
      this.notices.say(include ? 'Added to your ceremonies.' : 'Set aside. You can bring it back later.');
    });
  }
}
