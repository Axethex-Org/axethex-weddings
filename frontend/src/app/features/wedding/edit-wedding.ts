import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { Api } from '../../core/api';
import { weddingDates } from '../../core/dates';
import { Sender, newerVersion } from '../../core/form';
import type { Wedding, WeddingDetails } from '../../core/models';
import { Notices } from '../../core/notices';
import { Newer } from '../../shared/newer';
import { PageHeading } from '../../shared/page-heading';
import { WeddingForm } from '../weddings/wedding-form';
import { WeddingStore } from './wedding-store';

@Component({
  selector: 'app-edit-wedding',
  imports: [Newer, PageHeading, RouterLink, WeddingForm],
  template: `
    <div class="stack mx-auto max-w-3xl gap-6">
      <app-page-heading sticker="rings" heading="Wedding details" />
      @if (store.plans()) {
        <div class="card stack">
          @if (newer(); as theirs) {
            <app-newer [rows]="rows(theirs)" (useTheirs)="use(theirs)" (keepMine)="keep(theirs)" />
          }
          <app-wedding-form
            [wedding]="start()"
            [sender]="sender"
            action="Save details"
            (saved)="save($event)"
          >
            <a routerLink=".." class="link text-sm">Cancel</a>
          </app-wedding-form>
        </div>
        <section class="card stack items-start">
          <h2>When it's over</h2>
          <p>
            Archiving keeps everything and tidies your list. Guests' details are erased 90 days after the last
            event either way.
          </p>
          <div class="row">
            @for (each of statuses; track each[0]) {
              @if (each[0] !== start().status) {
                <button type="button" class="button" [disabled]="sender.busy()" (click)="move(each[0])">
                  {{ each[1] }}
                </button>
              }
            }
          </div>
        </section>
        @if (store.organises()) {
          <section class="card stack items-start">
            <h2>Delete this wedding</h2>
            <p>Everyone loses access at once. It's erased for good after 30 days.</p>
            <button type="button" class="button button-danger" [disabled]="sender.busy()" (click)="remove()">
              Delete wedding
            </button>
          </section>
        }
      } @else {
        <p class="card">Only the organiser or a coordinator can change these.</p>
      }
    </div>
  `,
})
export class EditWedding {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly notices = inject(Notices);
  protected readonly store = inject(WeddingStore);
  protected readonly sender = new Sender();
  protected readonly start = signal<Wedding>(this.store.wedding.value() as Wedding);
  protected readonly newer = signal<Wedding | null>(null);
  private mine?: WeddingDetails;
  protected readonly statuses = [
    ['planning', 'Back to planning'],
    ['completed', 'Mark as completed'],
    ['archived', 'Archive'],
  ] as const;

  protected rows(theirs: Wedding): (readonly [string, string])[] {
    return [
      ['Names', `${theirs.partner_one} & ${theirs.partner_two}`],
      ['When', weddingDates(theirs)],
      ['Where', theirs.locations.join(', ')],
    ];
  }

  protected use(theirs: Wedding): void {
    this.start.set(theirs);
    this.newer.set(null);
  }

  protected async keep(theirs: Wedding): Promise<void> {
    this.newer.set(null);
    if (this.mine) await this.save(this.mine, theirs.version);
  }

  protected async move(status: 'planning' | 'completed' | 'archived'): Promise<void> {
    await this.save({ ...this.start(), status });
  }

  protected async save(details: WeddingDetails, version = this.start().version): Promise<void> {
    this.mine = details;
    await this.sender.run(async () => {
      try {
        await this.api.put(this.store.path, { ...details, version });
      } catch (error) {
        this.newer.set(newerVersion<Wedding>(error));
        return;
      }
      await this.store.wedding.reload();
      this.notices.say('Saved.');
      await this.router.navigate(['/weddings', this.store.id]);
    });
  }

  protected async remove(): Promise<void> {
    const sure = await this.notices.ask({
      title: 'Delete this wedding?',
      text: 'Everyone loses access at once, and guests can no longer open their invitations.',
      action: 'Delete wedding',
      danger: true,
    });
    if (!sure) return;
    await this.sender.run(async () => {
      await this.api.delete(this.store.path);
      await this.router.navigate(['/weddings']);
    });
  }
}
