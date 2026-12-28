import { Component, input } from '@angular/core';

/** The name beside the mark. Put it in a link, or beside the page's own words. */
@Component({
  selector: 'app-logo',
  host: { class: 'inline-flex items-center gap-2' },
  template: `
    <img src="favicon.svg" alt="" class="size-10" />
    <span class="flex flex-wrap items-center gap-x-1.5">
      <span class="font-display text-xl font-black tracking-tight italic">AxeThex</span>
      <span class="-rotate-3 script text-2xl" [class]="light() ? 'text-sunshine' : 'text-rose'"
        >Weddings</span
      >
    </span>
  `,
})
export class Logo {
  /** For use on a dark background. */
  readonly light = input(false);
}
