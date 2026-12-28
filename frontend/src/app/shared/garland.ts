import { Component, computed, input } from '@angular/core';

interface Bloom {
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly colour: string;
}

const COLOURS = ['var(--color-marigold)', 'var(--color-sunshine)', 'var(--color-rose)'];
const SWAG = 120;

/** Marigolds strung in loops, with leaves where the string is tied. Only decoration. */
@Component({
  selector: 'app-garland',
  host: { class: 'pointer-events-none block w-full overflow-hidden', 'aria-hidden': 'true' },
  template: `
    <svg
      [attr.viewBox]="'0 0 ' + loops() * 120 + ' 74'"
      class="block h-full w-full"
      [attr.preserveAspectRatio]="fit()"
    >
      @for (tie of ties(); track tie) {
        <path
          [attr.d]="'M' + tie + ' 0q-13 13-5 31q13-9 5-31q-8 22 7 29q9-15-7-29'"
          fill="var(--color-leaf)"
        />
        <path [attr.d]="'M' + tie + ' 0v52'" stroke="var(--color-leaf)" stroke-width="1.5" />
        @for (drop of [30, 41, 51]; track drop; let last = $last) {
          <circle
            [attr.cx]="tie"
            [attr.cy]="drop"
            [attr.r]="last ? 7 : 5.5"
            [attr.fill]="last ? rose : gold"
          />
          <circle [attr.cx]="tie" [attr.cy]="drop" r="2" fill="#fff" fill-opacity=".45" />
        }
      }
      @for (bloom of blooms(); track $index) {
        <circle [attr.cx]="bloom.x" [attr.cy]="bloom.y" [attr.r]="bloom.r" [attr.fill]="bloom.colour" />
        <circle
          [attr.cx]="bloom.x"
          [attr.cy]="bloom.y"
          [attr.r]="bloom.r * 0.62"
          fill="none"
          stroke="#7a3b00"
          stroke-opacity=".28"
          stroke-dasharray="2 1.6"
        />
      }
    </svg>
  `,
})
export class Garland {
  readonly loops = input(6);
  readonly fit = input('xMidYMin slice');
  protected readonly gold = COLOURS[0];
  protected readonly rose = COLOURS[2];
  protected readonly ties = computed(() => Array.from({ length: this.loops() + 1 }, (_, n) => n * SWAG));
  protected readonly blooms = computed(() =>
    Array.from({ length: this.loops() }, (_, n) => loop(n * SWAG)).flat(),
  );
}

/** Blooms along a hanging string. */
function loop(from: number): Bloom[] {
  const steps = 12;
  return Array.from({ length: steps - 1 }, (_, n) => {
    const along = (n + 1) / steps;
    return {
      x: from + along * SWAG,
      y: 7 + 4 * 30 * along * (1 - along),
      r: 6.4,
      colour: COLOURS[n % 4 === 3 ? 1 : 0] ?? '',
    };
  });
}
