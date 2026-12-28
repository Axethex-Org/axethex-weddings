import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { Api } from '../../core/api';
import { ago } from '../../core/dates';
import { Sender } from '../../core/form';
import type { Ceremony, Detail, DetailVersion } from '../../core/models';
import { Notices } from '../../core/notices';
import { Icon } from '../../shared/icon';
import { WeddingStore } from '../wedding/wedding-store';
import { KIND_NAMES } from './kinds';

/** One detail of a ceremony: a suggestion, a question, or the family's own version. */
@Component({
  selector: 'app-detail-row',
  imports: [FormsModule, Icon],
  host: { class: 'block' },
  template: `
    <div class="stack gap-2 rounded-xl p-4" [class]="look()">
      <div class="row justify-between gap-2">
        <h4 class="font-display font-extrabold">{{ kinds[detail().kind] }}</h4>
        <span class="badge bg-surface">{{ state() }}</span>
      </div>
      @if (editing()) {
        <form class="stack gap-3" (ngSubmit)="save()">
          @if (detail().question) {
            <p class="font-semibold">{{ detail().question }}</p>
          }
          @if (detail().options.length) {
            <div class="flex flex-wrap gap-2">
              @for (option of detail().options; track option) {
                <button type="button" class="button button-small" (click)="text.set(option)">
                  {{ option }}
                </button>
              }
            </div>
          }
          <label class="field">
            How your family does it
            <textarea class="input" rows="3" name="text" maxlength="2000" [(ngModel)]="text"></textarea>
          </label>
          <label class="field">
            Who told you
            <input class="input" name="told" maxlength="200" [(ngModel)]="told" />
            <span class="hint">Optional. Only if they're happy to be named.</span>
          </label>
          <div class="row">
            <button class="button button-main button-small" [disabled]="sender.busy() || !text().trim()">
              Save and confirm
            </button>
            <button type="button" class="button button-small" (click)="editing.set(false)">Cancel</button>
          </div>
        </form>
      } @else {
        @if (detail().state === 'to_confirm') {
          <p>{{ detail().question }}</p>
        } @else {
          <p class="break-words whitespace-pre-line">{{ detail().text }}</p>
        }
        @if (detail().links.length) {
          <p class="text-sm">
            Read more:
            @for (link of detail().links; track link.url; let last = $last) {
              <a class="link" [href]="link.url" target="_blank" rel="noopener noreferrer">{{
                link.title
              }}</a>{{ last ? '' : ', ' }}
            }
          </p>
        }
        @if (detail().state === 'confirmed') {
          <p class="text-sm text-muted">
            Confirmed by {{ store.who(detail().confirmed_by)
            }}{{ detail().told_by ? '. Told by ' + detail().told_by : '' }}
          </p>
        }
        @if (store.plans()) {
          <div class="no-print row gap-2">
            @if (detail().state === 'suggestion') {
              <button
                type="button"
                class="button button-small"
                [disabled]="sender.busy()"
                (click)="confirm()"
              >
                <app-icon name="check" /> Confirm<span class="sr-only"> {{ kinds[detail().kind] }}</span>
              </button>
            }
            <button type="button" class="button button-small" (click)="edit()">
              {{ detail().state === 'to_confirm' ? 'Answer' : 'Edit'
              }}<span class="sr-only"> {{ kinds[detail().kind] }}</span>
            </button>
            <button type="button" class="link px-2 text-sm" [disabled]="sender.busy()" (click)="remove()">
              Remove<span class="sr-only"> {{ kinds[detail().kind] }}</span>
            </button>
            @if (detail().version > 1) {
              <button type="button" class="link px-2 text-sm" (click)="lookBack()">Earlier versions</button>
            }
          </div>
        }
        @if (versions(); as list) {
          <ul class="stack gap-1 border-t border-line pt-2 text-sm">
            @for (each of list; track each.version) {
              <li>
                <span class="text-muted">Until {{ ago(each.changed_at) }}:</span>
                {{ each.text || each.question }}
              </li>
            }
          </ul>
        }
      }
      @if (sender.error(); as error) {
        <p class="problem" role="alert">{{ error }}</p>
      }
    </div>
  `,
})
export class DetailRow {
  readonly ceremonyId = input.required<string>();
  readonly detail = input.required<Detail>();
  readonly changed = output<Ceremony | null>();
  private readonly api = inject(Api);
  private readonly notices = inject(Notices);
  protected readonly store = inject(WeddingStore);
  protected readonly kinds = KIND_NAMES;
  protected readonly ago = ago;
  protected readonly sender = new Sender();
  protected readonly editing = signal(false);
  protected readonly text = signal('');
  protected readonly told = signal('');
  protected readonly versions = signal<DetailVersion[] | null>(null);
  protected readonly look = computed(
    () => ({ suggestion: 'ai', to_confirm: 'ask', confirmed: 'ours' })[this.detail().state],
  );
  protected readonly state = computed(
    () =>
      ({ suggestion: 'AI suggestion', to_confirm: 'To confirm', confirmed: 'Confirmed' })[
        this.detail().state
      ],
  );
  private readonly path = computed(
    () => `${this.store.path}/ceremonies/${this.ceremonyId()}/details/${this.detail().id}`,
  );

  protected edit(): void {
    this.text.set(this.detail().text);
    this.told.set(this.detail().told_by);
    this.editing.set(true);
  }

  protected async confirm(): Promise<void> {
    await this.sender.run(async () => {
      const body = { version: this.detail().version };
      this.changed.emit(await this.api.post<Ceremony>(`${this.path()}/confirm`, body));
    });
  }

  protected async save(): Promise<void> {
    const body = { text: this.text(), told_by: this.told(), version: this.detail().version };
    await this.sender.run(async () => {
      this.changed.emit(await this.api.put<Ceremony>(this.path(), body));
      this.editing.set(false);
      this.versions.set(null);
    });
  }

  protected async remove(): Promise<void> {
    const sure = await this.notices.ask({
      title: 'Remove this note?',
      text: 'Its earlier versions go too.',
      action: 'Remove',
      danger: true,
    });
    if (sure) {
      await this.sender.run(async () => {
        await this.api.delete(this.path());
        this.changed.emit(null);
      });
    }
  }

  protected async lookBack(): Promise<void> {
    if (this.versions()) return this.versions.set(null);
    await this.sender.run(async () =>
      this.versions.set(await this.api.get<DetailVersion[]>(`${this.path()}/versions`)),
    );
  }
}
