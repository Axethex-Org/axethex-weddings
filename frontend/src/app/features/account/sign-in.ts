import { Component, computed, inject, input, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { Sender, ready } from '../../core/form';
import { keptInvitation } from '../../core/invitation';
import { Notices } from '../../core/notices';
import { Session } from '../../core/session';
import { FamilyScene } from '../../shared/family-scene';
import { Garland } from '../../shared/garland';

type Mode = 'in' | 'up' | 'forgot' | 'new';

const WORDS: Record<Mode, { title: string; action: string }> = {
  in: { title: 'Welcome back', action: 'Sign in' },
  up: { title: "Let's shape a celebration that feels like your family", action: 'Create account' },
  forgot: { title: 'Forgot your password?', action: 'Send me a link' },
  new: { title: 'Choose a new password', action: 'Save password' },
};

/** Signing in, creating an account and changing a password. */
@Component({
  selector: 'app-sign-in',
  imports: [FamilyScene, Garland, ReactiveFormsModule, RouterLink],
  template: `
    <div
      class="mx-auto max-w-md overflow-hidden rounded-hero bg-surface shadow-card lg:grid lg:max-w-5xl lg:grid-cols-2"
    >
      <div class="flex flex-col justify-between overflow-hidden bg-maroon text-white">
        <app-garland class="h-12 lg:h-16" [loops]="5" />
        <p class="hidden p-10 font-display text-4xl leading-tight font-black italic lg:block">
          Traditions remembered.<br /><span class="text-sunshine">Celebrations perfected.</span>
        </p>
        <app-family-scene class="h-36 px-4 lg:h-64" [light]="true" />
      </div>
      <div class="stack justify-center p-6 sm:p-10">
        @if (sentTo(); as email) {
          <h1>Check your email</h1>
          <p>
            We've sent a link to <strong class="break-words">{{ email }}</strong>. Open it on this device to
            carry on.
          </p>
          <p class="hint">
            Nothing there after a few minutes? Look in your spam folder.
            @if (mode() === 'up') {
              If you already have an account with this address, sign in instead.
            }
          </p>
          @if (sender.error(); as error) {
            <p class="problem" role="alert">{{ error }}</p>
          }
          <button type="button" class="button self-start" [disabled]="sender.busy()" (click)="again()">
            Send it again
          </button>
          <a routerLink="/sign-in" class="link" (click)="sentTo.set('')">Back to sign in</a>
        } @else {
          <h1>{{ words().title }}</h1>
          @if (invited) {
            <p>Your invitation to help is waiting for you.</p>
          }
          <form class="stack" [formGroup]="form" (ngSubmit)="send()">
            @if (mode() === 'up') {
              <label class="field">
                Your name
                <input class="input" formControlName="name" autocomplete="name" maxlength="60" />
                <span class="hint">This is what your family sees.</span>
              </label>
            }
            @if (mode() !== 'new') {
              <label class="field">
                Email
                <input class="input" type="email" formControlName="email" autocomplete="email" />
              </label>
            }
            @if (mode() !== 'forgot') {
              <label class="field">
                {{ mode() === 'in' ? 'Password' : 'New password' }}
                <input
                  class="input"
                  type="password"
                  formControlName="password"
                  [attr.autocomplete]="mode() === 'in' ? 'current-password' : 'new-password'"
                />
                @if (mode() !== 'in') {
                  <span class="hint">At least 8 characters.</span>
                }
              </label>
            }
            @if (sender.error(); as error) {
              <p class="problem" role="alert">{{ error }}</p>
            }
            <button class="button button-main" [disabled]="sender.busy()">{{ words().action }}</button>
          </form>
          @switch (mode()) {
            @case ('in') {
              <p class="row justify-between text-sm">
                <a routerLink="/sign-up" class="link">Create an account</a>
                <a routerLink="/forgot-password" class="link">Forgot your password?</a>
              </p>
            }
            @case ('up') {
              <p class="text-sm">
                Already have an account? <a routerLink="/sign-in" class="link">Sign in</a>
              </p>
            }
            @case ('forgot') {
              <a routerLink="/sign-in" class="link text-sm">Back to sign in</a>
            }
          }
        }
      </div>
    </div>
  `,
})
export class SignIn {
  readonly mode = input.required<Mode>();
  private readonly session = inject(Session);
  private readonly router = inject(Router);
  private readonly notices = inject(Notices);
  protected readonly words = computed(() => WORDS[this.mode()]);
  protected readonly sender = new Sender();
  protected readonly sentTo = signal('');
  protected readonly invited = keptInvitation() !== null;
  protected readonly form = inject(NonNullableFormBuilder).group({
    name: '',
    email: ['', Validators.email],
    password: '',
  });

  protected async send(): Promise<void> {
    if (!(await this.sender.run(() => this.act()))) return;
    const { email } = this.form.getRawValue();
    if (this.mode() === 'up' || this.mode() === 'forgot') this.sentTo.set(email.trim());
    else await this.router.navigate(['/weddings']);
  }

  protected async again(): Promise<void> {
    const email = this.sentTo();
    const sent = await this.sender.run(() =>
      this.mode() === 'up' ? this.session.resend(email) : this.session.sendPasswordLink(email),
    );
    if (sent) this.notices.say('Sent. It can take a minute to arrive.');
  }

  private async act(): Promise<void> {
    const { name, email, password } = this.form.getRawValue();
    const mode = this.mode();
    if (mode === 'up' && !name.trim()) throw new Error('Add your name, so your family knows who you are.');
    if (mode !== 'new' && (!email || !ready(this.form))) throw new Error('Check your email address.');
    if (mode === 'in' && !password) throw new Error('Type your password.');
    if ((mode === 'up' || mode === 'new') && password.length < 8) {
      throw new Error('Choose a password with at least 8 characters.');
    }
    if (mode === 'in') await this.session.signIn(email.trim(), password);
    if (mode === 'up') await this.session.signUp(name.trim(), email.trim(), password);
    if (mode === 'forgot') await this.session.sendPasswordLink(email.trim());
    if (mode === 'new') {
      await this.session.changePassword(password);
      this.notices.say('Your new password is saved.');
    }
  }
}
