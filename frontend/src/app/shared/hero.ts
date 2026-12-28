import { Component, input } from '@angular/core';

import { FamilyScene } from './family-scene';
import { Garland } from './garland';

/** A maroon panel with a garland across the top and a family beside the words. */
@Component({
  selector: 'app-hero',
  imports: [FamilyScene, Garland],
  host: {
    class: 'relative isolate block overflow-hidden rounded-hero bg-maroon text-white shadow-card',
  },
  template: `
    <div
      class="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_75%_60%,#a8324f_0%,transparent_60%)]"
    ></div>
    <app-garland class="absolute inset-x-0 top-0 -z-10 h-14 sm:h-16" [loops]="9" />
    <div class="grid items-end gap-x-4 lg:grid-cols-[1fr_1.05fr]">
      <div class="stack items-start gap-3 p-6 pt-20 sm:p-9 sm:pt-24 lg:self-center"><ng-content /></div>
      @if (scene()) {
        <app-family-scene class="h-44 px-3 sm:h-64 lg:h-80 lg:pt-10" [light]="true" />
      }
    </div>
  `,
})
export class Hero {
  readonly scene = input(true);
}
