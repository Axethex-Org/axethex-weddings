import { Component, type ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';

import { Api } from './core/api';
import { Sender } from './core/form';
import type { NotificationPage } from './core/models';
import { Notices } from './core/notices';
import { Session } from './core/session';
import { Dialog } from './shared/dialog';
import { Garland } from './shared/garland';
import { Logo } from './shared/logo';
import { Sticker } from './shared/sticker';

@Component({
  selector: 'app-root',
  imports: [Dialog, FormsModule, Garland, Logo, RouterLink, RouterOutlet, Sticker],
  host: { class: 'flex min-h-dvh flex-col' },
  template: `
    <button
      type="button"
      class="button button-main fixed top-2 left-2 z-50 -translate-y-24 focus:translate-y-0"
      (click)="main.focus()"
    >
      Skip to content
    </button>
    @if (!alone()) {
      <header class="bg-surface shadow-card">
        <div class="stripe"></div>
        <div class="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <a [routerLink]="session.userId() ? '/weddings' : '/'" class="flex"><app-logo /></a>
          @if (session.userId()) {
            <nav aria-label="Account" class="flex items-center gap-1">
              <a routerLink="/notifications" class="button-icon relative" [attr.aria-label]="bell()">
                <app-sticker name="bell" />
                @if (unread()) {
                  <span
                    class="absolute top-0.5 right-0 min-w-5 rounded-full bg-coral px-1 text-center text-xs font-bold"
                    >{{ unread() }}</span
                  >
                }
              </a>
              <a routerLink="/profile" class="link px-2 text-sm">Profile</a>
            </nav>
          } @else {
            <a routerLink="/sign-in" class="link text-sm">Sign in</a>
          }
        </div>
      </header>
    }
    <main #main tabindex="-1" class="w-full flex-1" [class]="alone() ? '' : 'mx-auto max-w-6xl px-4 py-6'">
      <router-outlet />
    </main>
    @if (!alone()) {
      <footer class="mt-10">
        <app-garland class="h-14 sm:h-16" [loops]="9" />
        <div class="bg-maroon text-white">
          <div class="row mx-auto max-w-6xl justify-between gap-4 px-4 pt-4 pb-28 text-sm sm:pb-8">
            <app-logo [light]="true" />
            <div class="row gap-x-5">
              <span>This is a pilot.</span>
              <a routerLink="/about" class="link link-light">About and privacy</a>
              @if (session.userId()) {
                <button type="button" class="link link-light" (click)="feedback.set(true)">
                  Send feedback
                </button>
              }
            </div>
          </div>
        </div>
      </footer>
    }

    <div
      role="status"
      class="pointer-events-none fixed inset-x-4 bottom-20 z-40 flex justify-center sm:bottom-6"
    >
      @if (notices.message(); as message) {
        <p class="rounded-full bg-ink px-5 py-3 text-sm font-semibold text-white shadow-xl">{{ message }}</p>
      }
    </div>

    @if (notices.question(); as question) {
      <app-dialog [heading]="question.title" (closed)="notices.reply(false)">
        <p>{{ question.text }}</p>
        <div class="row justify-end">
          <button type="button" class="button" (click)="notices.reply(false)">Cancel</button>
          <button
            type="button"
            class="button"
            [class]="question.danger ? 'button-danger' : 'button-main'"
            (click)="notices.reply(true)"
          >
            {{ question.action }}
          </button>
        </div>
      </app-dialog>
    }

    @if (feedback()) {
      <app-dialog heading="Tell us what you think" (closed)="feedback.set(false)">
        <form class="stack" (ngSubmit)="sendFeedback()">
          <label class="field">
            What's working, or getting in the way?
            <textarea
              class="input"
              rows="5"
              name="text"
              maxlength="2000"
              required
              [(ngModel)]="words"
            ></textarea>
          </label>
          <p class="hint">We get your words, your name and the page you're on.</p>
          @if (sender.error(); as error) {
            <p class="problem" role="alert">{{ error }}</p>
          }
          <button class="button button-main" [disabled]="sender.busy() || !words().trim()">
            Send feedback
          </button>
        </form>
      </app-dialog>
    }
  `,
})
export class App {
  protected readonly session = inject(Session);
  protected readonly notices = inject(Notices);
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly mainBox = viewChild.required<ElementRef<HTMLElement>>('main');
  protected readonly unread = signal(0);
  protected readonly feedback = signal(false);
  protected readonly words = signal('');
  protected readonly sender = new Sender();
  private readonly address = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects.split(/[?#]/)[0] ?? ''),
    ),
  );

  /** Guests and elders see only their own page. */
  protected readonly alone = computed(() => ['/i', '/review'].includes(this.address() ?? location.pathname));

  constructor() {
    let last: string | undefined;
    effect(() => {
      const address = this.address();
      if (this.session.userId() && address) void this.countUnread();
      if (last && address !== last) this.mainBox().nativeElement.focus({ preventScroll: true });
      last = address;
    });
  }

  protected bell(): string {
    return this.unread() ? `Notifications, ${this.unread()} new` : 'Notifications';
  }

  protected async sendFeedback(): Promise<void> {
    const page = this.router.url.split(/[?#]/)[0]?.split('/').at(-1) || 'weddings';
    const known = /^[a-z-]{1,30}$/.test(page) ? page : 'wedding';
    const body = { page: known, text: this.words() };
    if (await this.sender.run(() => this.api.post('/feedback', body))) {
      this.feedback.set(false);
      this.words.set('');
      this.notices.say('Thank you. We read every message.');
    }
  }

  private async countUnread(): Promise<void> {
    try {
      this.unread.set((await this.api.get<NotificationPage>('/notifications')).unread);
    } catch {
      // The count is a nicety. The notifications page reports its own errors.
    }
  }
}
