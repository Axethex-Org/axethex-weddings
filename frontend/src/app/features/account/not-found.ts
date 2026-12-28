import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Sticker } from '../../shared/sticker';

@Component({
  selector: 'app-not-found',
  imports: [RouterLink, Sticker],
  template: `
    <div class="card stack mx-auto max-w-lg items-center py-12 text-center">
      <app-sticker name="lamp" size="size-24" />
      <h1>We couldn't find that page</h1>
      <p>The link may be old, or part of it may be missing.</p>
      <a routerLink="/weddings" class="button button-main">Go to your weddings</a>
    </div>
  `,
})
export class NotFound {}
