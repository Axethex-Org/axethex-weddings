import { Component, computed, inject, input, linkedSignal, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { Api } from '../../core/api';
import { copyText, whatsappLink } from '../../core/copy';
import { dayOf } from '../../core/dates';
import { Sender } from '../../core/form';
import type { Ceremony, ReviewLink, ReviewRequest } from '../../core/models';
import { load } from '../../core/loaded';
import { Notices } from '../../core/notices';
import { Dialog } from '../../shared/dialog';
import { Icon } from '../../shared/icon';
import { WeddingStore } from '../wedding/wedding-store';

/** Make a link for an elder, who needs no account and sees only what they're asked. */
@Component({
  selector: 'app-ask-elder',
  imports: [Dialog, FormsModule, Icon],
  template: `
    <app-dialog heading="Ask an elder" (closed)="closed.emit()">
      @if (link(); as made) {
        <p>
          This link is only for <strong>{{ made.reviewer_name }}</strong>. It works until
          {{ dayOf(made.expires_at) }}, without an account. Share it now, because we can't show it again.
        </p>
        <label class="field">
          Their link
          <input class="input" readonly [value]="address()" (focus)="select($event)" />
        </label>
        <div class="row">
          <a class="button button-main" [href]="whatsapp()" target="_blank" rel="noopener noreferrer"
            ><app-icon name="send" /> Open WhatsApp</a
          >
          <button type="button" class="button" (click)="copy()"><app-icon name="copy" /> Copy link</button>
        </div>
      } @else {
        <p>
          They'll see one ceremony at a time, in large text. They can't see anything else in your wedding.
        </p>
        <form class="stack" (ngSubmit)="make()">
          <label class="field">
            Who are you asking?
            <input
              class="input"
              name="name"
              maxlength="120"
              [(ngModel)]="name"
              placeholder="For example: Nani"
            />
          </label>
          <label class="field">
            Their language
            <select class="input" name="language" [(ngModel)]="language">
              <option value="en">English</option>
              <option value="hi">हिन्दी (Hindi)</option>
            </select>
            <span class="hint">The page is in this language. Your notes stay as you wrote them.</span>
          </label>
          <fieldset class="stack gap-2">
            <legend class="mb-2 text-sm font-semibold">About which ceremonies?</legend>
            @for (each of ceremonies(); track each.id) {
              <label class="choice">
                <input type="checkbox" [checked]="chosen().includes(each.id)" (change)="toggle(each.id)" />
                {{ each.name }}
              </label>
            }
          </fieldset>
          @if (sender.error(); as error) {
            <p class="problem" role="alert">{{ error }}</p>
          }
          <button
            class="button button-main self-start"
            [disabled]="sender.busy() || !name().trim() || !chosen().length"
          >
            Make their link
          </button>
        </form>
      }
      @if (working().length) {
        <section class="stack gap-2 border-t border-line pt-4">
          <h3>Links that work now</h3>
          <ul class="stack gap-2">
            @for (each of working(); track each.id) {
              <li class="flex items-center justify-between gap-3 text-sm">
                <span>{{ each.reviewer_name }}, until {{ dayOf(each.expires_at) }}</span>
                <button type="button" class="button button-small" (click)="revoke(each)">Turn off</button>
              </li>
            }
          </ul>
        </section>
      }
    </app-dialog>
  `,
})
export class AskElder {
  readonly ceremonies = input.required<Ceremony[]>();
  readonly closed = output();
  private readonly api = inject(Api);
  private readonly store = inject(WeddingStore);
  private readonly notices = inject(Notices);
  private readonly path = `${this.store.path}/review-requests`;
  protected readonly dayOf = dayOf;
  protected readonly sender = new Sender();
  protected readonly name = signal('');
  protected readonly language = signal<'en' | 'hi'>('en');
  /** Start with the ceremonies that still have questions. */
  protected readonly chosen = linkedSignal(() =>
    this.ceremonies()
      .filter((each) => each.details.some((detail) => detail.state !== 'confirmed'))
      .map((each) => each.id),
  );
  protected readonly link = signal<ReviewLink | null>(null);
  protected readonly address = computed(() => `${location.origin}/review#${this.link()?.token ?? ''}`);
  protected readonly whatsapp = computed(() => whatsappLink(this.message()));
  private readonly requests = load(() => this.api.get<ReviewRequest[]>(this.path));
  protected readonly working = computed(() =>
    (this.requests.value() ?? []).filter(
      (each) => !each.revoked_at && new Date(each.expires_at).getTime() > Date.now(),
    ),
  );

  private message(): string {
    const wedding = this.store.wedding.value();
    const couple = [wedding?.partner_one, wedding?.partner_two];
    return this.link()?.language === 'hi'
      ? `${couple.join(' और ')} के विवाह की रस्मों के बारे में हम आपसे जानना चाहते हैं। कृपया यह पृष्ठ खोलें: ${this.address()}`
      : `We'd love to know how you remember our wedding traditions, for ${couple.join(' and ')}. Please open this page: ${this.address()}`;
  }

  protected toggle(id: string): void {
    this.chosen.update((all) => (all.includes(id) ? all.filter((each) => each !== id) : [...all, id]));
  }

  protected async make(): Promise<void> {
    const body = {
      reviewer_name: this.name(),
      language: this.language(),
      ceremony_ids: this.chosen(),
    };
    await this.sender.run(async () => this.link.set(await this.api.post<ReviewLink>(this.path, body)));
    await this.requests.reload();
  }

  protected copy(): Promise<void> {
    return copyText(this.address(), this.notices);
  }

  protected select(event: Event): void {
    (event.target as HTMLInputElement).select();
  }

  protected async revoke(each: ReviewRequest): Promise<void> {
    await this.sender.run(() => this.api.delete(`${this.path}/${each.id}`));
    if (this.link()?.id === each.id) this.link.set(null);
    await this.requests.reload();
  }
}
