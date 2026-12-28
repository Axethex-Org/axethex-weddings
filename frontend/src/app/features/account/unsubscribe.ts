import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { Api } from '../../core/api';
import { Sender } from '../../core/form';

/** Turns off emails about weddings for the owner of the link, without signing in. */
@Component({
  selector: 'app-unsubscribe',
  imports: [RouterLink],
  template: `
    <div class="card stack mx-auto max-w-lg items-start">
      @if (!token) {
        <h1>This link is incomplete</h1>
        <p>You can also turn emails off in Notifications, once you've signed in.</p>
      } @else if (done()) {
        <h1>Emails are off</h1>
        <p role="status">
          We won't email you about your weddings. News still shows up in the app, and you can turn emails back
          on in Notifications.
        </p>
      } @else {
        <h1>Turn off emails about your weddings?</h1>
        <p>You'll still get emails that you ask for, such as a link for a new password.</p>
        @if (sender.error(); as error) {
          <p class="problem" role="alert">{{ error }}</p>
        }
        <button type="button" class="button button-main" [disabled]="sender.busy()" (click)="turnOff()">
          Turn emails off
        </button>
      }
      <a routerLink="/notifications" class="link">Go to Notifications</a>
    </div>
  `,
})
export class Unsubscribe {
  private readonly api = inject(Api);
  protected readonly token = inject(ActivatedRoute).snapshot.fragment;
  protected readonly sender = new Sender();
  protected readonly done = signal(false);

  protected async turnOff(): Promise<void> {
    const path = `/email/unsubscribe?token=${encodeURIComponent(this.token ?? '')}`;
    if (await this.sender.run(() => this.api.post(path))) this.done.set(true);
  }
}
