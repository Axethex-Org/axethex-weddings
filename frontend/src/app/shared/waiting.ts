import { Component, input } from '@angular/core';

import type { Loaded } from '../core/loaded';

/** What a page shows until its content arrives, with a retry if it doesn't. */
@Component({
  selector: 'app-waiting',
  template: `
    @if (on().error(); as error) {
      <div class="card stack items-start" role="alert">
        <p>{{ error }}</p>
        <button type="button" class="button" (click)="on().reload()">Try again</button>
      </div>
    } @else {
      <div role="status" class="stack">
        <span class="sr-only">Loading</span>
        <div class="h-24 animate-pulse rounded-card bg-line"></div>
        <div class="h-24 animate-pulse rounded-card bg-line/60"></div>
      </div>
    }
  `,
})
export class Waiting {
  readonly on = input.required<Loaded<unknown>>();
}
