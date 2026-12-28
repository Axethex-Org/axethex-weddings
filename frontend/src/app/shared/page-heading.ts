import { Component, input } from '@angular/core';

import { Sticker, type StickerName } from './sticker';

/** The title of a page, with its picture. Buttons go inside. */
@Component({
  selector: 'app-page-heading',
  imports: [Sticker],
  host: { class: 'row justify-between' },
  template: `
    <div class="flex min-w-0 items-center gap-3.5">
      <span class="tile size-12 -rotate-3 bg-surface shadow-card">
        <app-sticker [name]="sticker()" size="size-8" />
      </span>
      <div class="min-w-0">
        <h1 class="sm:text-3xl">{{ heading() }}</h1>
        @if (lead(); as words) {
          <p class="text-sm text-muted sm:text-base">{{ words }}</p>
        }
      </div>
    </div>
    <ng-content />
  `,
})
export class PageHeading {
  readonly sticker = input.required<StickerName>();
  readonly heading = input.required<string>();
  readonly lead = input('');
}
