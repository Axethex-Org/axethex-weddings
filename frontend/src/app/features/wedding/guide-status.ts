import { Component, inject, input } from '@angular/core';

import type { Draft } from '../../core/models';
import { Sticker } from '../../shared/sticker';
import { Guide } from './guide';

/** Whether Wedding Guide is thinking, or couldn't answer. */
@Component({
  selector: 'app-guide-status',
  imports: [Sticker],
  host: { class: 'empty:hidden' },
  template: `
    @if (guide.sender.error(); as error) {
      <p class="problem" role="alert">{{ error }}</p>
    }
    @if (draft(); as draft) {
      @if (draft.status === 'pending') {
        <p role="status" class="flex items-center gap-3 rounded-2xl bg-marigold-soft p-4 font-semibold">
          <app-sticker name="lamp" size="size-9" class="animate-pulse" />
          Wedding Guide is thinking. This can take a minute or two, and you can carry on meanwhile.
        </p>
      } @else if (draft.status === 'failed') {
        <p class="problem" role="alert">{{ draft.error }}</p>
      }
    }
  `,
})
export class GuideStatus {
  readonly draft = input<Draft | undefined>();
  protected readonly guide = inject(Guide);
}
