import { Component, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { Api } from '../../core/api';
import { Sender } from '../../core/form';
import { forgetInvitation, keepInvitation, keptInvitation } from '../../core/invitation';
import { load } from '../../core/loaded';
import type { Preview } from '../../core/models';
import { Session } from '../../core/session';
import { FamilyScene } from '../../shared/family-scene';
import { Garland } from '../../shared/garland';
import { Waiting } from '../../shared/waiting';

/** An invitation. Its secret is after the #, so it never reaches the server's logs. */
@Component({
  selector: 'app-join',
  imports: [FamilyScene, Garland, RouterLink, Waiting],
  template: `
    <div class="mx-auto max-w-lg">
      @if (!token) {
        <div class="card stack items-start">
          <h1>This link is incomplete</h1>
          <p>Ask the organiser to send you the whole invitation link again.</p>
        </div>
      } @else if (preview.value(); as wedding) {
        <div class="overflow-hidden rounded-hero bg-surface shadow-card">
          <div class="bg-maroon">
            <app-garland class="h-12" [loops]="5" /><app-family-scene class="h-44 px-4" [light]="true" />
          </div>
          <div class="stack p-6 sm:p-8">
            <p class="font-semibold text-rose">{{ wedding.organiser_name }} has invited you</p>
            <h1>{{ wedding.wedding_name }}</h1>
            <p>
              @if (wedding.role === 'coordinator') {
                You'll help to plan everything, including the guests and invitations.
              } @else {
                You'll help with the ceremonies, the calendar and the tasks.
              }
            </p>
            @if (sender.error(); as error) {
              <p class="problem" role="alert">{{ error }}</p>
            }
            @if (session.userId()) {
              <button type="button" class="button button-main" [disabled]="sender.busy()" (click)="join()">
                Join this wedding
              </button>
              <button type="button" class="link self-center text-sm" (click)="notNow()">Not now</button>
            } @else {
              <p>
                Create a free account to join. It's only for the family who plan the wedding. Guests don't
                need one.
              </p>
              <a routerLink="/sign-up" class="button button-main">Create an account</a>
              <a routerLink="/sign-in" class="button">I already have an account</a>
            }
          </div>
        </div>
      } @else {
        <h1 class="mb-4">Your invitation</h1>
        <app-waiting [on]="preview" />
        @if (preview.error()) {
          <button type="button" class="link mt-4" (click)="notNow()">Go to your weddings</button>
        }
      }
    </div>
  `,
})
export class Join {
  protected readonly session = inject(Session);
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  protected readonly token = inject(ActivatedRoute).snapshot.fragment || keptInvitation();
  protected readonly sender = new Sender();
  protected readonly preview = load(() => this.look());

  private async look(): Promise<Preview> {
    await this.session.restore();
    const preview = await this.api.post<Preview>('/member-invitations/preview', { token: this.token });
    if (this.token) keepInvitation(this.token);
    return preview;
  }

  protected async join(): Promise<void> {
    await this.sender.run(async () => {
      const joined = await this.api.post<{ wedding_id: string }>('/member-invitations/accept', {
        token: this.token,
      });
      forgetInvitation();
      await this.router.navigate(['/weddings', joined.wedding_id]);
    });
  }

  protected async notNow(): Promise<void> {
    forgetInvitation();
    await this.router.navigate(['/weddings']);
  }
}
