import { Component, computed, input } from '@angular/core';

const ROUND = 2 * Math.PI * 25;

/** How much of something is done, as a ring with the numbers inside. */
@Component({
  selector: 'app-ring',
  template: `
    <span class="relative inline-flex size-20 items-center justify-center">
      <svg viewBox="0 0 60 60" class="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx="30" cy="30" r="25" fill="none" stroke="var(--color-line)" stroke-width="7" />
        @if (part()) {
          <circle
            cx="30"
            cy="30"
            r="25"
            fill="none"
            [attr.stroke]="colour()"
            stroke-width="7"
            stroke-linecap="round"
            [attr.stroke-dasharray]="line()"
          />
        }
      </svg>
      <span class="font-display text-lg font-black tabular-nums">{{ part() }}/{{ whole() }}</span>
    </span>
  `,
})
export class Ring {
  readonly part = input.required<number>();
  readonly whole = input.required<number>();
  readonly colour = input('var(--color-leaf)');
  protected readonly line = computed(() => {
    const share = this.whole() ? Math.min(1, this.part() / this.whole()) : 0;
    return `${share * ROUND} ${ROUND}`;
  });
}
