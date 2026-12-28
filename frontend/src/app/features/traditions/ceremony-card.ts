import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { Api } from '../../core/api';
import { Sender } from '../../core/form';
import type { Ceremony, DetailKind, Review } from '../../core/models';
import { Notices } from '../../core/notices';
import { Dialog } from '../../shared/dialog';
import { Icon } from '../../shared/icon';
import { Sticker } from '../../shared/sticker';
import { Guide } from '../wedding/guide';
import { GuideStatus } from '../wedding/guide-status';
import { WeddingStore } from '../wedding/wedding-store';
import { listed } from '../weddings/wedding-form';
import { DetailRow } from './detail-row';
import { KINDS, KIND_NAMES } from './kinds';
import { RecordReview } from './record-review';
import { ReviewRow } from './review-row';

/** One ceremony, with everything the family knows and still wants to know about it. */
@Component({
  selector: 'app-ceremony-card',
  imports: [DetailRow, Dialog, FormsModule, GuideStatus, Icon, RecordReview, ReviewRow, Sticker],
  host: { class: 'block' },
  template: `
    <article
      class="overflow-hidden rounded-card border border-line bg-surface shadow-card"
      [id]="ceremony().id"
    >
      <h3>
        <button
          type="button"
          class="flex w-full items-center gap-3 p-4 text-left hover:bg-ivory sm:p-5"
          [attr.aria-expanded]="open()"
          (click)="open.set(!open())"
        >
          <span class="tile bg-rose-soft"><app-sticker name="lamp" /></span>
          <span class="min-w-0 flex-1">
            <span class="block text-lg break-words sm:text-xl">{{ ceremony().name }}</span>
            <span class="block font-sans text-sm font-normal text-muted">{{ summary() }}</span>
          </span>
          <app-icon name="down" class="transition-transform" [class.rotate-180]="open()" />
        </button>
      </h3>
      @if (open()) {
        <div class="stack border-t border-line p-4 sm:p-5">
          @if (ceremony().other_names?.length) {
            <p class="text-sm text-muted">Also called {{ ceremony().other_names?.join(', ') }}</p>
          }
          @if (ceremony().why) {
            <p class="ai rounded-xl p-3 text-sm">
              <strong>Why AI suggested it:</strong> {{ ceremony().why }}
            </p>
          }
          @for (review of waiting(); track review.id) {
            <app-review-row [review]="review" [ceremony]="ceremony()" (changed)="changed.emit()" />
          }
          <div class="grid items-start gap-3 md:grid-cols-2">
            @for (detail of ceremony().details; track detail.id) {
              <app-detail-row [ceremonyId]="ceremony().id" [detail]="detail" (changed)="changed.emit()" />
            } @empty {
              <p class="text-muted">
                Nothing is written down yet. Add what you know, or ask for suggestions.
              </p>
            }
          </div>
          @if (adding()) {
            <form class="stack gap-3 rounded-xl bg-ivory p-4" (ngSubmit)="add()">
              <label class="field">
                What is it about?
                <select class="input" name="kind" [(ngModel)]="kind">
                  @for (each of kinds; track each[0]) {
                    <option [value]="each[0]">{{ each[1] }}</option>
                  }
                </select>
              </label>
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
                  Add note
                </button>
                <button type="button" class="button button-small" (click)="adding.set(false)">Cancel</button>
              </div>
            </form>
          }
          @if (draft(); as draft) {
            <app-guide-status [draft]="draft" />
            @if (draft.ceremony; as found) {
              <div class="ai stack gap-3 rounded-xl p-4">
                <h4 class="font-display font-extrabold">More from Wedding Guide</h4>
                <ul class="stack gap-2 text-sm">
                  @for (detail of found.details; track $index) {
                    <li>
                      <strong>{{ names[detail.kind] }}:</strong> {{ detail.text || detail.question }}
                    </li>
                  } @empty {
                    <li>It had nothing to add this time.</li>
                  }
                </ul>
                <div class="row">
                  @if (found.details.length) {
                    <button
                      type="button"
                      class="button button-main button-small"
                      [disabled]="sender.busy()"
                      (click)="use(draft.id)"
                    >
                      Add these
                    </button>
                  }
                  <button type="button" class="button button-small" (click)="guide.clear(draft)">
                    Clear
                  </button>
                </div>
                <p class="hint">Nothing that your family confirmed will change.</p>
              </div>
            }
          }
          @if (sender.error(); as error) {
            <p class="problem" role="alert">{{ error }}</p>
          }
          <div class="row gap-2">
            @if (!adding()) {
              <button type="button" class="button button-small" (click)="adding.set(true)">
                <app-icon name="add" /> Add a family note
              </button>
            }
            @if (store.plans()) {
              <button
                type="button"
                class="button button-small"
                [disabled]="guide.sender.busy()"
                (click)="more()"
              >
                <app-icon name="spark" /> Ask AI for more
              </button>
            }
            <button type="button" class="button button-small" (click)="recording.set(true)">
              Write down what an elder said
            </button>
            @if (store.plans()) {
              <button type="button" class="link px-2 text-sm" (click)="rename()">Rename</button>
              @if (others().length) {
                <button type="button" class="link px-2 text-sm" (click)="combining.set(true)">Combine</button>
              }
              <button type="button" class="link px-2 text-sm" (click)="setStatus('skipped')">
                Not for us
              </button>
            }
            @if (ceremony().origin === 'ai') {
              <button type="button" class="link px-2 text-sm" (click)="reporting.set(true)">
                Report a problem
              </button>
            }
          </div>
        </div>
      }
    </article>

    @if (recording()) {
      <app-record-review [ceremony]="ceremony()" (closed)="recording.set(false)" (saved)="changed.emit()" />
    }
    @if (renaming()) {
      <app-dialog heading="Rename this ceremony" (closed)="renaming.set(false)">
        <form class="stack" (ngSubmit)="saveName()">
          <label class="field">
            Your family's name for it
            <input class="input" name="name" maxlength="120" [(ngModel)]="name" />
          </label>
          <label class="field">
            Other names or spellings
            <input class="input" name="others" [(ngModel)]="otherNames" />
            <span class="hint">Separate them with commas.</span>
          </label>
          <label class="field">
            Whose tradition is it?
            <select class="input" name="side" [(ngModel)]="side">
              <option value="both">Both sides</option>
              <option value="one">{{ store.wedding.value()?.partner_one }}'s side</option>
              <option value="two">{{ store.wedding.value()?.partner_two }}'s side</option>
            </select>
          </label>
          @if (sender.error(); as error) {
            <p class="problem" role="alert">{{ error }}</p>
          }
          <div class="row justify-between">
            <button class="button button-main" [disabled]="sender.busy() || !name().trim()">Save</button>
            <button type="button" class="button button-danger" [disabled]="sender.busy()" (click)="remove()">
              Delete ceremony
            </button>
          </div>
        </form>
      </app-dialog>
    }
    @if (combining()) {
      <app-dialog heading="Combine two ceremonies" (closed)="combining.set(false)">
        <form class="stack" (ngSubmit)="combine()">
          <p>
            Notes, roles, tasks and events of {{ ceremony().name }} move to the other one, which keeps its
            name.
          </p>
          <label class="field">
            Combine it with
            <select class="input" name="into" [(ngModel)]="into">
              <option value="">Choose…</option>
              @for (each of others(); track each.id) {
                <option [value]="each.id">{{ each.name }}</option>
              }
            </select>
          </label>
          @if (sender.error(); as error) {
            <p class="problem" role="alert">{{ error }}</p>
          }
          <button class="button button-main self-start" [disabled]="sender.busy() || !into()">
            Combine them
          </button>
        </form>
      </app-dialog>
    }
    @if (reporting()) {
      <app-dialog heading="Report a problem" (closed)="reporting.set(false)">
        <form class="stack" (ngSubmit)="report()">
          <p>We're sorry. A person on our team reads the suggestion and your words.</p>
          <label class="field">
            What's the problem?
            <select class="input" name="reason" [(ngModel)]="reason">
              <option value="wrong">It's wrong</option>
              <option value="hurtful">It's hurtful or disrespectful</option>
              <option value="other">Something else</option>
            </select>
          </label>
          <label class="field">
            Tell us more, if you like
            <textarea class="input" rows="4" name="words" maxlength="2000" [(ngModel)]="words"></textarea>
          </label>
          @if (sender.error(); as error) {
            <p class="problem" role="alert">{{ error }}</p>
          }
          <button class="button button-main self-start" [disabled]="sender.busy()">Send report</button>
        </form>
      </app-dialog>
    }
  `,
})
export class CeremonyCard {
  readonly ceremony = input.required<Ceremony>();
  readonly reviews = input<Review[]>([]);
  /** The other ceremonies that it could be combined with. */
  readonly others = input<Ceremony[]>([]);
  readonly changed = output();
  private readonly api = inject(Api);
  private readonly notices = inject(Notices);
  protected readonly store = inject(WeddingStore);
  protected readonly guide = inject(Guide);
  protected readonly kinds = KINDS;
  protected readonly names = KIND_NAMES;
  protected readonly sender = new Sender();
  protected readonly open = signal(false);
  protected readonly adding = signal(false);
  protected readonly recording = signal(false);
  protected readonly renaming = signal(false);
  protected readonly reporting = signal(false);
  protected readonly kind = signal<DetailKind>('other');
  protected readonly text = signal('');
  protected readonly told = signal('');
  protected readonly name = signal('');
  protected readonly otherNames = signal('');
  protected readonly combining = signal(false);
  protected readonly into = signal('');
  protected readonly side = signal<Ceremony['side']>('both');
  protected readonly reason = signal<'wrong' | 'hurtful' | 'other'>('wrong');
  protected readonly words = signal('');
  protected readonly draft = computed(() => this.guide.latest('ceremony', this.ceremony().id));
  protected readonly waiting = computed(() =>
    this.reviews().filter((each) => each.ceremony_id === this.ceremony().id && each.status === 'waiting'),
  );
  protected readonly summary = computed(() => {
    const states = this.ceremony().details.map((each) => each.state);
    const count = (state: string) => states.filter((each) => each === state).length;
    const words = [
      [count('confirmed'), 'confirmed'],
      [count('suggestion'), 'suggested'],
      [count('to_confirm'), 'to ask'],
      [this.waiting().length, 'from elders'],
    ] as const;
    const shown = words.filter(([n]) => n).map(([n, word]) => `${n} ${word}`);
    return shown.join(' · ') || 'Nothing written down yet';
  });
  private readonly path = computed(() => `${this.store.path}/ceremonies/${this.ceremony().id}`);

  protected async add(): Promise<void> {
    const body = { kind: this.kind(), text: this.text(), told_by: this.told() };
    if (await this.sender.run(() => this.api.post(`${this.path()}/details`, body))) {
      this.adding.set(false);
      this.text.set('');
      this.told.set('');
      this.changed.emit();
    }
  }

  protected more(): Promise<void> {
    return this.guide.ask({ kind: 'ceremony', ceremony_id: this.ceremony().id });
  }

  protected async use(draftId: string): Promise<void> {
    if (await this.sender.run(() => this.api.post(`${this.store.path}/ai/drafts/${draftId}/details`))) {
      await this.guide.look();
      this.changed.emit();
    }
  }

  protected rename(): void {
    this.name.set(this.ceremony().name);
    this.otherNames.set(this.ceremony().other_names.join(', '));
    this.side.set(this.ceremony().side);
    this.renaming.set(true);
  }

  protected async saveName(): Promise<void> {
    if (await this.change({ name: this.name(), other_names: listed(this.otherNames()), side: this.side() })) {
      this.renaming.set(false);
    }
  }

  protected async setStatus(status: Ceremony['status']): Promise<void> {
    if (await this.change({ status })) this.notices.say('Set aside. You can bring it back at any time.');
  }

  private async change(values: Partial<Ceremony>): Promise<boolean> {
    const { name, other_names, side, status, version } = this.ceremony();
    const body = { name, other_names, side, status, version, ...values };
    const saved = await this.sender.run(() => this.api.put(this.path(), body));
    if (saved) this.changed.emit();
    return saved;
  }

  protected async combine(): Promise<void> {
    if (await this.sender.run(() => this.api.post(`${this.path()}/combine`, { into: this.into() }))) {
      this.combining.set(false);
      this.notices.say('Combined.');
      this.changed.emit();
    }
  }

  protected async remove(): Promise<void> {
    const sure = await this.notices.ask({
      title: `Delete ${this.ceremony().name}?`,
      text: 'Its notes, roles and lists are deleted too. To keep them, choose “Not for us” instead.',
      action: 'Delete ceremony',
      danger: true,
    });
    if (!sure) return;
    if (await this.sender.run(() => this.api.delete(this.path()))) {
      this.renaming.set(false);
      this.notices.say('Deleted, with its notes.');
      this.changed.emit();
    }
  }

  protected async report(): Promise<void> {
    const body = { reason: this.reason(), words: this.words() };
    if (await this.sender.run(() => this.api.post(`${this.path()}/report`, body))) {
      this.reporting.set(false);
      this.notices.say('Thank you. A person will read it.');
    }
  }
}
