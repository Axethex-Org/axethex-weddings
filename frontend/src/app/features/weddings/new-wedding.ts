import { Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { Api } from '../../core/api';
import { Sender } from '../../core/form';
import type { Wedding, WeddingDetails } from '../../core/models';
import { PageHeading } from '../../shared/page-heading';
import { NEW_WEDDING, WeddingForm } from './wedding-form';

@Component({
  selector: 'app-new-wedding',
  imports: [PageHeading, RouterLink, WeddingForm],
  template: `
    <div class="stack mx-auto max-w-3xl gap-6">
      <app-page-heading
        sticker="rings"
        heading="A new wedding"
        lead="Two names are enough. You can change everything later."
      />
      <div class="card">
        <app-wedding-form
          [wedding]="blank"
          [isNew]="true"
          [sender]="sender"
          action="Create wedding"
          (saved)="create($event)"
        >
          <a routerLink="/weddings" class="link text-sm">Cancel</a>
        </app-wedding-form>
      </div>
    </div>
  `,
})
export class NewWedding {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  protected readonly blank = NEW_WEDDING;
  protected readonly sender = new Sender();

  protected async create(details: WeddingDetails): Promise<void> {
    await this.sender.run(async () => {
      const made = await this.api.post<Wedding>('/weddings', { ...details, adults_agree: true });
      await this.router.navigate(['/weddings', made.id]);
    });
  }
}
