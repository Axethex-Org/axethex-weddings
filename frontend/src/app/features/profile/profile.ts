import { Component, inject } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { Api } from '../../core/api';
import { ago } from '../../core/dates';
import { Sender, ready } from '../../core/form';
import { load } from '../../core/loaded';
import type { Profile, SignedInPlace } from '../../core/models';
import { Notices } from '../../core/notices';
import { saveFile } from '../../core/save-file';
import { Session } from '../../core/session';
import { Avatar } from '../../shared/avatar';
import { PageHeading } from '../../shared/page-heading';
import { Waiting } from '../../shared/waiting';

@Component({
  selector: 'app-profile',
  imports: [Avatar, PageHeading, ReactiveFormsModule, RouterLink, Waiting],
  template: `
    <div class="stack mx-auto max-w-2xl gap-6">
      <app-page-heading sticker="flower" heading="Your profile" />
      @if (profile.value()) {
        <form class="card stack" [formGroup]="form" (ngSubmit)="save()">
          <div class="row">
            <app-avatar [name]="form.getRawValue().display_name" [colour]="form.getRawValue().colour" />
            <span class="hint">This is how your family sees you.</span>
          </div>
          <label class="field">
            Your name
            <input class="input" formControlName="display_name" maxlength="60" autocomplete="name" />
          </label>
          <label class="field">
            Colour
            <select class="input" formControlName="colour">
              <option value="violet">Violet</option>
              <option value="coral">Coral</option>
              <option value="sunshine">Sunshine</option>
              <option value="mint">Mint</option>
            </select>
          </label>
          <label class="field">
            Time zone
            <select class="input" formControlName="time_zone">
              <option value="">Same as this device</option>
              @for (each of zones; track each) {
                <option [value]="each">{{ each.replaceAll('_', ' ') }}</option>
              }
            </select>
          </label>
          <label class="field">
            Language you prefer
            <select class="input" formControlName="language">
              <option value="en">English</option>
              <option value="hi">हिन्दी (Hindi)</option>
            </select>
            <span class="hint">The planning pages are only in English for now.</span>
          </label>
          @if (sender.error(); as error) {
            <p class="problem" role="alert">{{ error }}</p>
          }
          <button class="button button-main self-start" [disabled]="sender.busy()">Save profile</button>
        </form>
        <section class="card stack">
          <h2>Where you're signed in</h2>
          @if (places.value(); as list) {
            <ul class="divide-y divide-line">
              @for (place of list; track place.id) {
                <li class="row justify-between py-3">
                  <span>
                    {{ place.device }}
                    @if (place.current) {
                      <span class="badge bg-mint-soft">This device</span>
                    }
                    <span class="block text-sm text-muted">Last used {{ ago(place.last_seen_at) }}</span>
                  </span>
                  @if (!place.current) {
                    <button type="button" class="button button-small" (click)="end(place)">
                      Sign out there
                    </button>
                  }
                </li>
              }
            </ul>
          } @else {
            <app-waiting [on]="places" />
          }
          <div class="row">
            <button type="button" class="button" (click)="signOut()">Sign out</button>
            <a routerLink="/new-password" class="link text-sm">Change your password</a>
          </div>
        </section>
        <section class="card stack items-start">
          <h2>Your data</h2>
          <p>Download a copy of what we keep about you.</p>
          <button type="button" class="button" [disabled]="sender.busy()" (click)="download()">
            Download my data
          </button>
        </section>
        <section class="card stack items-start">
          <h2>Delete your account</h2>
          <p>
            Your profile is deleted. The notes and tasks you added stay with the family, shown as “Former
            member”. Hand over or delete the weddings you organise first.
          </p>
          @if (removal.error(); as error) {
            <p class="problem" role="alert">{{ error }}</p>
          }
          <button
            type="button"
            class="button button-danger"
            [disabled]="removal.busy()"
            (click)="deleteAccount()"
          >
            Delete account
          </button>
        </section>
      } @else {
        <app-waiting [on]="profile" />
      }
    </div>
  `,
})
export class ProfilePage {
  private readonly api = inject(Api);
  private readonly session = inject(Session);
  private readonly router = inject(Router);
  private readonly notices = inject(Notices);
  protected readonly ago = ago;
  protected readonly zones = Intl.supportedValuesOf('timeZone');
  protected readonly sender = new Sender();
  protected readonly removal = new Sender();
  protected readonly form = inject(NonNullableFormBuilder).group({
    display_name: ['', [Validators.required, Validators.pattern(/\S/)]],
    colour: 'violet' as Profile['colour'],
    language: 'en' as 'en' | 'hi',
    time_zone: '',
  });
  protected readonly profile = load(async () => {
    const profile = await this.api.get<Profile>('/me');
    this.form.patchValue(profile);
    return profile;
  });
  protected readonly places = load(() => this.api.get<SignedInPlace[]>('/me/sessions'));

  protected async save(): Promise<void> {
    if (!ready(this.form)) return this.sender.error.set('Add your name, so your family knows who you are.');
    const saved = await this.sender.run(() => this.api.put('/me', this.form.getRawValue()));
    if (saved) this.notices.say('Your profile is saved.');
  }

  protected async end(place: SignedInPlace): Promise<void> {
    if (await this.sender.run(() => this.api.delete(`/me/sessions/${place.id}`))) await this.places.reload();
  }

  protected async download(): Promise<void> {
    await this.sender.run(async () => {
      const data = await this.api.get<unknown>('/me/export');
      saveFile('my-data.json', JSON.stringify(data, null, 2), 'application/json');
    });
  }

  protected async signOut(): Promise<void> {
    await this.session.signOut();
    await this.router.navigate(['/sign-in']);
  }

  protected async deleteAccount(): Promise<void> {
    const sure = await this.notices.ask({
      title: 'Delete your account?',
      text: "This can't be undone. You'll lose access to all your weddings.",
      action: 'Delete my account',
      danger: true,
    });
    if (sure && (await this.removal.run(() => this.api.delete('/me')))) await this.signOut();
  }
}
