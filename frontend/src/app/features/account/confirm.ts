import { Component, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { Sender } from '../../core/form';
import { type EmailLink, Session } from '../../core/session';

const WORDS: Record<EmailLink, { title: string; text: string; action: string; page: string }> = {
  email: {
    title: 'One last step',
    text: 'Confirm your email address, and your account is ready.',
    action: 'Confirm my email',
    page: '/weddings',
  },
  recovery: {
    title: 'Choose a new password',
    text: 'Carry on to pick a new password for your account.',
    action: 'Carry on',
    page: '/new-password',
  },
};

/**
 * Where the links in our account emails lead. Some email services open every link to
 * check it, so the secret is only used once a person presses the button.
 */
@Component({
  selector: 'app-confirm',
  imports: [RouterLink],
  template: `
    <div class="card stack mx-auto max-w-lg items-start">
      @if (words && secret) {
        <h1>{{ words.title }}</h1>
        <p>{{ words.text }}</p>
        @if (sender.error(); as error) {
          <p class="problem" role="alert">{{ error }}</p>
          @if (kind === 'recovery') {
            <a routerLink="/forgot-password" class="link">Get a new link</a>
          } @else {
            <a routerLink="/sign-in" class="link">Go to sign in</a>
          }
        } @else {
          <button type="button" class="button button-main" [disabled]="sender.busy()" (click)="confirm()">
            {{ words.action }}
          </button>
        }
      } @else {
        <h1>This link is incomplete</h1>
        <p>Open the link in your email again, or copy all of it into your browser.</p>
        <a routerLink="/sign-in" class="link">Go to sign in</a>
      }
    </div>
  `,
})
export class Confirm {
  private readonly session = inject(Session);
  private readonly router = inject(Router);
  private readonly given = new URLSearchParams(inject(ActivatedRoute).snapshot.fragment ?? '');
  protected readonly secret = this.given.get('token_hash');
  protected readonly kind = this.given.get('type') as EmailLink;
  protected readonly words = Object.hasOwn(WORDS, this.kind) ? WORDS[this.kind] : null;
  protected readonly sender = new Sender();

  protected async confirm(): Promise<void> {
    const { words, secret } = this;
    if (!words || !secret) return;
    const worked = await this.sender.run(() => this.session.confirm(secret, this.kind));
    // Replacing the address keeps the used link out of the browser's history.
    if (worked) await this.router.navigateByUrl(words.page, { replaceUrl: true });
  }
}
