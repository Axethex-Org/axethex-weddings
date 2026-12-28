import { Component, computed, inject, output, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { encode } from 'uqr';

import { Api } from '../../core/api';
import { showDate } from '../../core/dates';
import { Sender, ready } from '../../core/form';
import { load } from '../../core/loaded';
import type { MemberInvitation, NewMemberInvitation } from '../../core/models';
import { Notices } from '../../core/notices';
import { Dialog } from '../../shared/dialog';
import { Waiting } from '../../shared/waiting';
import { WeddingStore } from '../wedding/wedding-store';

/** Invite people by email or with a link, and turn old links off. */
@Component({
  selector: 'app-invite',
  imports: [Dialog, ReactiveFormsModule, Waiting],
  template: `
    <app-dialog heading="Invite relatives to help" (closed)="closed.emit()">
      @if (link(); as link) {
        <p>
          Anyone with this link can join as a {{ link.role }} until
          <strong>{{ showDate(link.expires_at.slice(0, 10)) }}</strong>. Copy it now, because we can't show it
          again.
        </p>
        <label class="field">
          Invitation link
          <input class="input" readonly [value]="address()" (focus)="select($event)" />
        </label>
        <button type="button" class="button button-main self-start" (click)="copy()">Copy link</button>
        <svg
          [attr.viewBox]="code().box"
          class="mx-auto w-48"
          role="img"
          aria-label="QR code for joining this wedding"
        >
          <path [attr.d]="code().path" fill="currentColor" />
        </svg>
      } @else {
        <fieldset class="stack gap-2">
          <legend class="mb-2 text-sm font-semibold">What will they help with?</legend>
          <label class="choice">
            <input
              type="radio"
              name="role"
              [checked]="role() === 'contributor'"
              (change)="role.set('contributor')"
            />
            <span
              ><strong>Contributor.</strong> Ceremonies, calendar and tasks. They can't see the guests.</span
            >
          </label>
          <label class="choice">
            <input
              type="radio"
              name="role"
              [checked]="role() === 'coordinator'"
              (change)="role.set('coordinator')"
            />
            <span><strong>Coordinator.</strong> All of that, and the guests and invitations too.</span>
          </label>
        </fieldset>
        <form class="stack gap-3" [formGroup]="form" (ngSubmit)="send()">
          <label class="field">
            Invite by email
            <input
              class="input"
              type="email"
              formControlName="email"
              autocomplete="off"
              placeholder="name@example.com"
            />
            <span class="hint">We'll email them a link that works once.</span>
          </label>
          <button class="button button-main self-start" [disabled]="sender.busy()">Send invitation</button>
        </form>
        <p class="border-t border-line pt-4">
          Or share one link with several relatives. It works for 14 days, and you can turn it off at any time.
        </p>
        <button type="button" class="button self-start" [disabled]="sender.busy()" (click)="create()">
          Create a link
        </button>
      }
      @if (sender.error(); as error) {
        <p class="problem" role="alert">{{ error }}</p>
      }
      <section class="stack gap-3 border-t border-line pt-4">
        <h3>Links that work now</h3>
        @if (links.value(); as list) {
          <ul class="stack gap-2">
            @for (each of list; track each.id) {
              <li class="flex items-center justify-between gap-3 text-sm">
                <span class="min-w-0 break-words">
                  {{ each.email ? 'Sent to ' + each.email : 'Made' }} for a {{ each.role }},
                  {{ showDate(each.created_at.slice(0, 10), false) }}, works until
                  {{ showDate(each.expires_at.slice(0, 10), false) }}
                </span>
                <button
                  type="button"
                  class="button button-small"
                  [disabled]="sender.busy()"
                  (click)="revoke(each)"
                >
                  Turn off
                </button>
              </li>
            } @empty {
              <li class="text-sm text-muted">None.</li>
            }
          </ul>
        } @else {
          <app-waiting [on]="links" />
        }
      </section>
    </app-dialog>
  `,
})
export class Invite {
  readonly closed = output();
  private readonly api = inject(Api);
  private readonly store = inject(WeddingStore);
  private readonly notices = inject(Notices);
  private readonly path = `${this.store.path}/member-invitations`;
  protected readonly showDate = showDate;
  protected readonly sender = new Sender();
  protected readonly form = inject(NonNullableFormBuilder).group({
    email: ['', [Validators.required, Validators.email]],
  });
  protected readonly role = signal<'coordinator' | 'contributor'>('contributor');
  protected readonly link = signal<NewMemberInvitation | null>(null);
  protected readonly links = load(() => this.api.get<MemberInvitation[]>(this.path));
  /** The secret goes after the #, which browsers never send to a server. */
  protected readonly address = computed(() => `${location.origin}/join#${this.link()?.token ?? ''}`);
  protected readonly code = computed(() => {
    const { data, size } = encode(this.address(), { border: 2 });
    const squares = data.flatMap((row, y) => row.flatMap((on, x) => (on ? [`M${x} ${y}h1v1h-1z`] : [])));
    return { box: `0 0 ${size} ${size}`, path: squares.join('') };
  });

  protected async send(): Promise<void> {
    const { email } = this.form.getRawValue();
    if (!ready(this.form)) return this.sender.error.set('Check the email address.');
    if (await this.sender.run(() => this.api.post(`${this.path}/email`, { email, role: this.role() }))) {
      this.form.reset();
      this.notices.say(`We've emailed an invitation to ${email}.`);
    }
    await this.links.reload();
  }

  protected async create(): Promise<void> {
    await this.sender.run(async () =>
      this.link.set(await this.api.post<NewMemberInvitation>(this.path, { role: this.role() })),
    );
    await this.links.reload();
  }

  protected select(event: Event): void {
    (event.target as HTMLInputElement).select();
  }

  protected async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.address());
      this.notices.say('Link copied.');
    } catch {
      this.sender.error.set("Your browser didn't let us copy it. Select the link and copy it yourself.");
    }
  }

  protected async revoke(each: MemberInvitation): Promise<void> {
    if (!(await this.sender.run(() => this.api.delete(`${this.path}/${each.id}`)))) return;
    if (each.id === this.link()?.id) this.link.set(null);
    this.notices.say('That link no longer works.');
    await this.links.reload();
  }
}
