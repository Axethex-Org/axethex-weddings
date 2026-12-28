import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { Api } from '../../core/api';
import { dayOf } from '../../core/dates';
import { Sender, newerVersion } from '../../core/form';
import type { Draft, GuestPage, Invitation, InvitationDetails } from '../../core/models';
import { Notices } from '../../core/notices';
import { Empty } from '../../shared/empty';
import { Icon } from '../../shared/icon';
import { Newer } from '../../shared/newer';
import { PageHeading } from '../../shared/page-heading';
import { Waiting } from '../../shared/waiting';
import { Guide } from '../wedding/guide';
import { GuideStatus } from '../wedding/guide-status';
import { WeddingStore } from '../wedding/wedding-store';
import { InvitationArt } from './invitation-art';
import { InvitationCard, type Language } from './invitation-card';

const DESIGNS = [
  ['garland', 'Garland'],
  ['arch', 'Archway'],
  ['lanterns', 'Lanterns'],
  ['simple', 'Simple'],
] as const;
const COLOURS = [
  ['rose', 'Rose', 'bg-rose'],
  ['marigold', 'Marigold', 'bg-marigold'],
  ['leaf', 'Leaf', 'bg-leaf'],
  ['ink', 'Ink', 'bg-ink'],
] as const;
const NAMES = { en: 'English', hi: 'Hindi' } as const;

/** Write the invitation, see what guests will see, and approve it. */
@Component({
  selector: 'app-invitations',
  imports: [
    Empty,
    FormsModule,
    GuideStatus,
    Icon,
    InvitationArt,
    InvitationCard,
    Newer,
    PageHeading,
    RouterLink,
    Waiting,
  ],
  providers: [Guide],
  template: `
    @if (!store.wedding.value()) {
      <app-waiting [on]="store.wedding" />
    } @else if (!store.plans()) {
      <app-empty sticker="envelope">The organiser and coordinators look after the invitation.</app-empty>
    } @else if (invitation.value(); as saved) {
      <div class="stack gap-6">
        <app-page-heading
          sticker="envelope"
          heading="Invitation"
          lead="Write it, check it, then share it with each household."
        />
        <section
          class="rounded-card p-5"
          [class]="saved.status === 'approved' ? 'bg-leaf-soft' : 'bg-marigold-soft'"
          aria-labelledby="state"
        >
          <div class="row justify-between">
            <div>
              <h2 id="state">
                {{ saved.status === 'approved' ? 'Approved, and ready to share' : 'Not approved yet' }}
              </h2>
              @if (saved.status === 'approved') {
                <p>
                  Approved by {{ store.who(saved.approved_by) }}, {{ dayOf(saved.approved_at ?? '') }}. A
                  change to the words, events or guest list needs a new approval.
                </p>
              } @else if (saved.to_do.length) {
                <p>Before you can approve it:</p>
                <ul class="mt-1 list-disc pl-5">
                  @for (each of saved.to_do; track each) {
                    <li>{{ each }}</li>
                  }
                </ul>
              } @else {
                <p>Look through the preview. If everything is right, approve it.</p>
              }
            </div>
            @if (saved.status === 'approved') {
              <a routerLink="../guests" class="button button-main">Share with guests</a>
            } @else if (!saved.to_do.length) {
              <button
                type="button"
                class="button button-main"
                [disabled]="sender.busy() || dirty() || !preview() || previewOf() !== saved.fingerprint"
                (click)="approve(saved)"
              >
                <app-icon name="check" /> Approve invitation
              </button>
            }
          </div>
          @if (dirty()) {
            <p class="mt-2 text-sm font-semibold">You have changes that aren't saved.</p>
          }
        </section>
        <div class="grid items-start gap-6 lg:grid-cols-2">
          <form class="card stack" (ngSubmit)="save()">
            <h2>Words and design</h2>
            @if (newer(); as theirs) {
              <app-newer [rows]="rows(theirs)" (useTheirs)="use(theirs)" (keepMine)="keep(theirs)" />
            }
            <fieldset>
              <legend class="mb-2 text-sm font-semibold">Design</legend>
              <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
                @for (each of designs; track each[0]) {
                  <label
                    class="relative cursor-pointer overflow-hidden rounded-xl border-2 bg-ivory text-center text-sm font-semibold has-focus-visible:outline-3 has-focus-visible:outline-primary"
                    [class]="form().design === each[0] ? 'border-primary' : 'border-line'"
                  >
                    <input
                      class="sr-only"
                      type="radio"
                      name="design"
                      [value]="each[0]"
                      [checked]="form().design === each[0]"
                      (change)="set({ design: each[0] })"
                    />
                    <span class="block h-14 overflow-hidden"
                      ><app-invitation-art [design]="each[0]" class="text-rose"
                    /></span>
                    <span class="flex items-center justify-center gap-1 p-2">
                      @if (form().design === each[0]) {
                        <app-icon name="check" />
                      }
                      {{ each[1] }}
                    </span>
                  </label>
                }
              </div>
            </fieldset>
            <fieldset>
              <legend class="mb-2 text-sm font-semibold">Colour</legend>
              <div class="flex flex-wrap gap-2">
                @for (each of colours; track each[0]) {
                  <label
                    class="flex min-h-11 cursor-pointer items-center gap-2 rounded-full border-2 px-3 text-sm font-semibold has-focus-visible:outline-3 has-focus-visible:outline-primary"
                    [class]="form().colour === each[0] ? 'border-primary' : 'border-line'"
                  >
                    <input
                      class="sr-only"
                      type="radio"
                      name="colour"
                      [value]="each[0]"
                      [checked]="form().colour === each[0]"
                      (change)="set({ colour: each[0] })"
                    />
                    <span class="size-5 rounded-full" [class]="each[2]"></span> {{ each[1] }}
                  </label>
                }
              </div>
            </fieldset>
            <label class="field">
              Language
              <select
                class="input"
                name="language"
                [ngModel]="form().language"
                (ngModelChange)="set({ language: $event })"
              >
                <option value="en">English</option>
                <option value="hi">Hindi</option>
                <option value="both">English and Hindi</option>
              </select>
              <span class="hint">With both, each household starts in its own language and can switch.</span>
            </label>
            @for (code of languages(); track code) {
              <fieldset class="stack rounded-2xl bg-ivory p-4">
                <legend class="float-left mb-2 font-display text-lg font-extrabold">{{ names[code] }}</legend>
                <label class="field clear-both">
                  Heading in {{ names[code] }}
                  <input
                    class="input"
                    maxlength="200"
                    [attr.lang]="code"
                    [name]="'heading-' + code"
                    [ngModel]="heading(code)"
                    (ngModelChange)="write(code, 'heading', $event)"
                  />
                </label>
                <label class="field">
                  Message in {{ names[code] }}
                  <textarea
                    class="input"
                    rows="6"
                    maxlength="1500"
                    [attr.lang]="code"
                    [name]="'message-' + code"
                    [ngModel]="message(code)"
                    (ngModelChange)="write(code, 'message', $event)"
                  ></textarea>
                </label>
                @if (unchecked(code)) {
                  <label class="choice ai rounded-xl p-3">
                    <input
                      type="checkbox"
                      [name]="'checked-' + code"
                      [checked]="false"
                      (change)="check(code)"
                    />
                    <span
                      >AI wrote these words. Someone who reads {{ names[code] }} well has checked them.</span
                    >
                  </label>
                }
                <div class="row gap-2">
                  <button
                    type="button"
                    class="button button-small"
                    [disabled]="guide.sender.busy() || waiting()"
                    (click)="suggest(code)"
                  >
                    <app-icon name="spark" /> Suggest words
                  </button>
                  @if (canTranslate(code)) {
                    <button
                      type="button"
                      class="button button-small"
                      [disabled]="guide.sender.busy() || waiting() || dirty()"
                      (click)="translate(code)"
                    >
                      Translate from {{ names[other(code)] }}
                    </button>
                  }
                </div>
                @for (draft of draftsIn(code); track draft.id) {
                  <app-guide-status [draft]="draft" />
                  @if (draft.wording ?? draft.translate; as idea) {
                    <div class="ai stack rounded-xl p-4" [attr.lang]="code">
                      <p class="text-sm font-semibold" lang="en">AI suggestion</p>
                      <p class="font-semibold">{{ idea.heading }}</p>
                      <p class="whitespace-pre-line">{{ idea.message }}</p>
                      <div class="row" lang="en">
                        <button type="button" class="button button-small" (click)="take(draft, code)">
                          Use these words
                        </button>
                        <button type="button" class="link text-sm" (click)="guide.clear(draft)">
                          No thanks
                        </button>
                      </div>
                    </div>
                  }
                }
              </fieldset>
            }
            <label class="field">
              Style or details for the suggestion
              <input
                class="input"
                name="note"
                maxlength="500"
                [(ngModel)]="note"
                placeholder="For example: warm and short"
              />
              <span class="hint">Optional. Please leave out phone numbers and addresses.</span>
            </label>
            <label class="field">
              Who's inviting
              <textarea
                class="input"
                rows="2"
                name="hosts"
                maxlength="200"
                [ngModel]="form().hosts"
                (ngModelChange)="set({ hosts: $event })"
              ></textarea>
              <span class="hint">Optional. Name whoever you like, in any order.</span>
            </label>
            <label class="field">
              Reply by
              <input
                class="input"
                type="date"
                name="reply_by"
                [ngModel]="form().reply_by"
                (ngModelChange)="set({ reply_by: $event || null })"
              />
            </label>
            @if (sender.error(); as error) {
              <p class="problem" role="alert">{{ error }}</p>
            }
            <button class="button button-main self-start" [disabled]="sender.busy() || !dirty()">
              Save invitation
            </button>
          </form>
          <section class="stack lg:sticky lg:top-4" aria-labelledby="preview">
            <h2 id="preview" class="text-2xl">What guests see</h2>
            @if (preview(); as page) {
              @if (form().language === 'both') {
                <div class="flex gap-2" role="group" aria-label="Preview language">
                  @for (code of languages(); track code) {
                    <button
                      type="button"
                      class="button button-small"
                      [attr.aria-pressed]="shown() === code"
                      [class.button-main]="shown() === code"
                      (click)="showing.set(code)"
                    >
                      {{ names[code] }}
                    </button>
                  }
                </div>
              }
              <p class="hint">
                An example with every event. Each household sees only its own name and the events it's invited
                to.
              </p>
              <app-invitation-card [page]="page" [language]="shown()" />
            } @else {
              <app-empty sticker="envelope">Save some words to see the preview.</app-empty>
            }
          </section>
        </div>
      </div>
    } @else {
      <app-waiting [on]="invitation" />
    }
  `,
})
export class InvitationsPage {
  private readonly api = inject(Api);
  private readonly notices = inject(Notices);
  protected readonly store = inject(WeddingStore);
  protected readonly guide = inject(Guide);
  protected readonly designs = DESIGNS;
  protected readonly colours = COLOURS;
  protected readonly names = NAMES;
  protected readonly dayOf = dayOf;
  protected readonly sender = new Sender();
  private readonly path = `${this.store.path}/invitation`;
  protected readonly invitation = this.store.live(() => this.api.get<Invitation>(this.path));
  private readonly mine = signal<InvitationDetails | null>(null);
  protected readonly newer = signal<Invitation | null>(null);
  private readonly fetched = signal<GuestPage | null>(null);
  /** The fingerprint that the preview was made from, so nobody approves something they haven't seen. */
  protected readonly previewOf = signal('');
  protected readonly note = signal('');
  protected readonly showing = signal<Language>('en');
  protected readonly form = computed(() => this.mine() ?? details(this.invitation.value()));
  protected readonly dirty = computed(() => this.mine() !== null);
  protected readonly languages = computed((): Language[] => {
    const { language } = this.form();
    return language === 'both' ? ['en', 'hi'] : [language];
  });
  protected readonly shown = computed(() =>
    this.languages().includes(this.showing()) ? this.showing() : (this.languages()[0] ?? 'en'),
  );
  protected readonly waiting = computed(() => this.guide.drafts().some((each) => each.status === 'pending'));
  /** The saved invitation, with changes to the words and design shown at once. */
  protected readonly preview = computed(() => {
    const page = this.fetched();
    return page && { ...page, words: { ...page.words, ...this.form() } as GuestPage['words'] };
  });

  constructor() {
    effect(() => {
      const saved = this.invitation.value();
      if (saved?.version) untracked(() => void this.look(saved.fingerprint));
    });
  }

  private async look(fingerprint: string): Promise<void> {
    if (this.previewOf() === fingerprint) return;
    try {
      this.fetched.set(await this.api.get<GuestPage>(`${this.path}/preview`));
      this.previewOf.set(fingerprint);
    } catch {
      // The preview stays as it was, and approving waits until it's fresh.
    }
  }

  protected set(change: Partial<InvitationDetails>): void {
    this.mine.set({ ...this.form(), ...change });
  }

  protected heading(code: Language): string {
    return this.form()[`heading_${code}`];
  }

  protected message(code: Language): string {
    return this.form()[`message_${code}`];
  }

  protected unchecked(code: Language): boolean {
    return this.form()[`unchecked_${code}`];
  }

  protected write(code: Language, part: 'heading' | 'message', text: string): void {
    this.set({ [`${part}_${code}`]: text });
  }

  protected check(code: Language): void {
    this.set({ [`unchecked_${code}`]: false });
  }

  protected other(code: Language): Language {
    return code === 'en' ? 'hi' : 'en';
  }

  protected canTranslate(code: Language): boolean {
    return (
      this.form().language === 'both' && !!this.heading(this.other(code)) && !!this.message(this.other(code))
    );
  }

  protected draftsIn(code: Language): Draft[] {
    return this.guide
      .drafts()
      .filter((each) => (each.kind === 'wording' || each.kind === 'translate') && each.language === code)
      .slice(0, 1);
  }

  protected suggest(code: Language): Promise<void> {
    return this.guide.ask({ kind: 'wording', language: code, note: this.note() });
  }

  protected translate(code: Language): Promise<void> {
    return this.guide.ask({ kind: 'translate', language: code });
  }

  protected async take(draft: Draft, code: Language): Promise<void> {
    const idea = draft.wording ?? draft.translate;
    if (!idea) return;
    this.set({
      [`heading_${code}`]: idea.heading,
      [`message_${code}`]: idea.message,
      [`unchecked_${code}`]: true,
    });
    await this.guide.clear(draft);
  }

  protected rows(theirs: Invitation): (readonly [string, string])[] {
    return this.languages().flatMap((code) => [
      [`Heading in ${NAMES[code]}`, theirs[`heading_${code}`]] as const,
      [`Message in ${NAMES[code]}`, theirs[`message_${code}`]] as const,
    ]);
  }

  protected use(theirs: Invitation): void {
    this.newer.set(null);
    this.mine.set(null);
    this.invitation.value.set(theirs);
  }

  protected async keep(theirs: Invitation): Promise<void> {
    this.newer.set(null);
    await this.save(theirs.version);
  }

  protected async save(version = this.invitation.value()?.version ?? 0): Promise<void> {
    const body = { ...this.form(), version };
    await this.sender.run(async () => {
      try {
        const saved = await this.api.put<Invitation>(this.path, body);
        this.mine.set(null);
        this.invitation.value.set(saved);
        this.notices.say('Saved.');
      } catch (error) {
        this.newer.set(newerVersion<Invitation>(error));
      }
    });
  }

  protected async approve(saved: Invitation): Promise<void> {
    const sure = await this.notices.ask({
      title: 'Approve this invitation?',
      text: 'Guests will see these words, events, dates and places. Nothing is sent until you share it.',
      action: 'Approve',
    });
    if (!sure) return;
    const body = { fingerprint: saved.fingerprint };
    await this.sender.run(async () =>
      this.invitation.value.set(await this.api.post<Invitation>(`${this.path}/approve`, body)),
    );
  }
}

function details(saved: Invitation | undefined): InvitationDetails {
  return {
    design: saved?.design ?? 'garland',
    colour: saved?.colour ?? 'rose',
    language: saved?.language ?? 'en',
    heading_en: saved?.heading_en ?? '',
    message_en: saved?.message_en ?? '',
    heading_hi: saved?.heading_hi ?? '',
    message_hi: saved?.message_hi ?? '',
    hosts: saved?.hosts ?? '',
    reply_by: saved?.reply_by ?? null,
    unchecked_en: saved?.unchecked_en ?? false,
    unchecked_hi: saved?.unchecked_hi ?? false,
  };
}
