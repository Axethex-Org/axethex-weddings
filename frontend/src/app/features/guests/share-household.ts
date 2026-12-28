import { Component, effect, inject, input, output, signal, untracked } from '@angular/core';

import { Api, ApiError } from '../../core/api';
import { copyText } from '../../core/copy';
import { dayOf } from '../../core/dates';
import { Sender } from '../../core/form';
import type { GuestList, Household, ShareLink } from '../../core/models';
import { Notices } from '../../core/notices';
import { Dialog } from '../../shared/dialog';
import { Icon } from '../../shared/icon';
import { WeddingStore } from '../wedding/wedding-store';

/** Share one household's invitation from your own WhatsApp, then go on to the next. */
@Component({
  selector: 'app-share-household',
  imports: [Dialog, Icon],
  template: `
    <app-dialog [heading]="'Share with ' + household().name" (closed)="closed.emit()">
      @if (again()) {
        <p>
          You marked this as shared
          {{ household().shared_at ? 'on ' + dayOf(household().shared_at ?? '') : 'before' }}. Share it again?
        </p>
        <button type="button" class="button button-main self-start" (click)="fetch(true)">Share again</button>
      } @else if (link(); as ready) {
        <p
          class="rounded-2xl bg-leaf-soft p-4 text-sm break-words whitespace-pre-line"
          [attr.lang]="household().language"
        >
          {{ ready.message }}
        </p>
        <div class="row">
          <a
            class="button button-main"
            [href]="ready.whatsapp_url"
            target="_blank"
            rel="noopener noreferrer"
            (click)="opened.set(true)"
          >
            <app-icon name="send" /> Open WhatsApp
          </a>
          <button type="button" class="button" (click)="copy(ready.message, 'Message copied.')">
            <app-icon name="copy" /> Copy message
          </button>
          <button type="button" class="link px-2 text-sm" (click)="copy(ready.url, 'Link copied.')">
            Copy only the link
          </button>
        </div>
        <p class="hint">
          WhatsApp opens with this message, and you press send. We can't see whether it was sent or read.
        </p>
        @if (opened()) {
          <div class="row rounded-2xl bg-ivory p-4">
            <strong class="flex-1">Did you send it?</strong>
            <button type="button" class="button button-main" [disabled]="sender.busy()" (click)="mark()">
              Yes, mark as shared
            </button>
            <button type="button" class="button" (click)="closed.emit()">Not yet</button>
          </div>
        }
      } @else if (!sender.error()) {
        <p role="status">Getting their link…</p>
      }
      @if (sender.error(); as error) {
        <p class="problem" role="alert">{{ error }}</p>
      }
    </app-dialog>
  `,
})
export class ShareHousehold {
  readonly household = input.required<Household>();
  readonly closed = output();
  readonly shared = output<GuestList>();
  private readonly api = inject(Api);
  private readonly notices = inject(Notices);
  private readonly path = `${inject(WeddingStore).path}/guests`;
  protected readonly dayOf = dayOf;
  protected readonly sender = new Sender();
  protected readonly link = signal<ShareLink | null>(null);
  protected readonly again = signal(false);
  protected readonly opened = signal(false);

  constructor() {
    effect(() => {
      this.household();
      untracked(() => void this.fetch(false));
    });
  }

  protected async fetch(again: boolean): Promise<void> {
    this.link.set(null);
    this.again.set(false);
    this.opened.set(false);
    await this.sender.run(async () => {
      try {
        this.link.set(await this.api.post<ShareLink>(`${this.path}/${this.household().id}/link`, { again }));
      } catch (error) {
        if (!(error instanceof ApiError) || error.code !== 'already_shared') throw error;
        this.again.set(true);
      }
    });
  }

  protected async copy(words: string, done: string): Promise<void> {
    await copyText(words, this.notices, done);
    this.opened.set(true);
  }

  protected async mark(): Promise<void> {
    await this.sender.run(async () =>
      this.shared.emit(await this.api.post<GuestList>(`${this.path}/${this.household().id}/shared`)),
    );
  }
}
