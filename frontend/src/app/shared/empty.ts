import { Component, input } from '@angular/core';

import { Sticker, type StickerName } from './sticker';

/** What a list shows before it has anything in it. The words go inside. */
@Component({
  selector: 'app-empty',
  imports: [Sticker],
  host: { class: 'card flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left' },
  template: `
    <span class="inline-flex size-20 shrink-0 items-center justify-center rounded-full bg-marigold-soft">
      <app-sticker [name]="sticker()" size="size-12" />
    </span>
    <div class="font-display text-lg font-bold text-balance"><ng-content /></div>
  `,
})
export class Empty {
  readonly sticker = input.required<StickerName>();
}
