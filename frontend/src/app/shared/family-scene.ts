import { Component, computed, input } from '@angular/core';

type Hair = 'short' | 'bun' | 'long' | 'curly' | 'bald';

interface Figure {
  readonly x: number;
  readonly size: number;
  readonly skin: string;
  readonly hair: Hair;
  readonly hairColour: string;
  readonly robe: string;
  readonly sash: string;
  readonly flower?: boolean;
  readonly glasses?: boolean;
}

const DARK = '#2b1a1f';
const GREY = '#c9c3c4';
const GOLD = 'var(--color-sunshine)';

/** Relatives of several ages around a couple. Nobody's part in the wedding is shown. */
const FIGURES: readonly Figure[] = [
  {
    x: 74,
    size: 0.92,
    skin: '#a9714b',
    hair: 'bun',
    hairColour: GREY,
    robe: 'var(--color-leaf)',
    sash: GOLD,
    glasses: true,
  },
  {
    x: 132,
    size: 1,
    skin: '#c58a5f',
    hair: 'bald',
    hairColour: GREY,
    robe: '#f4d9a8',
    sash: 'var(--color-marigold)',
  },
  { x: 402, size: 1, skin: '#8d5a3b', hair: 'curly', hairColour: DARK, robe: '#2a7f9e', sash: GOLD },
  {
    x: 460,
    size: 0.94,
    skin: '#d9a27a',
    hair: 'long',
    hairColour: DARK,
    robe: 'var(--color-marigold)',
    sash: 'var(--color-rose)',
    flower: true,
  },
  {
    x: 186,
    size: 0.6,
    skin: '#b97c53',
    hair: 'short',
    hairColour: DARK,
    robe: 'var(--color-coral)',
    sash: GOLD,
  },
  {
    x: 350,
    size: 0.55,
    skin: '#9a6442',
    hair: 'bun',
    hairColour: DARK,
    robe: '#8ec9b0',
    sash: 'var(--color-rose)',
    flower: true,
  },
  {
    x: 236,
    size: 1.08,
    skin: '#b97c53',
    hair: 'long',
    hairColour: DARK,
    robe: 'var(--color-rose)',
    sash: GOLD,
    flower: true,
  },
  {
    x: 300,
    size: 1.12,
    skin: '#8d5a3b',
    hair: 'short',
    hairColour: DARK,
    robe: '#fff3dc',
    sash: 'var(--color-rose)',
  },
];

/** A family under a canopy of flowers, drawn for this product. Only decoration. */
@Component({
  selector: 'app-family-scene',
  host: { class: 'block', 'aria-hidden': 'true' },
  template: `
    <svg viewBox="0 0 534 300" class="block h-full w-full" [attr.preserveAspectRatio]="fit()">
      <circle cx="268" cy="168" r="136" fill="var(--color-sunshine)" fill-opacity=".34" />
      <circle cx="268" cy="168" r="106" fill="var(--color-marigold)" fill-opacity=".22" />
      @for (leaf of leaves; track $index) {
        <path
          d="M0 0q-13-22 0-46q13 24 0 46"
          [attr.fill]="leaf[3]"
          [attr.transform]="'translate(' + leaf[0] + ' ' + leaf[1] + ') rotate(' + leaf[2] + ')'"
        />
      }
      <path d="M22 276Q22 60 268 34Q514 60 514 276" fill="none" stroke="var(--color-leaf)" stroke-width="5" />
      @for (bloom of canopy; track $index) {
        <circle [attr.cx]="bloom[0]" [attr.cy]="bloom[1]" [attr.r]="bloom[2]" [attr.fill]="bloom[3]" />
        <circle
          [attr.cx]="bloom[0]"
          [attr.cy]="bloom[1]"
          [attr.r]="bloom[2] * 0.45"
          fill="#fff"
          fill-opacity=".35"
        />
      }
      <ellipse cx="268" cy="282" rx="248" ry="13" [attr.fill]="ground()" />
      @for (each of figures; track $index) {
        <g [attr.transform]="'translate(' + each.x + ' 282) scale(' + each.size + ')'">
          @if (each.hair === 'long') {
            <path d="M-22-138q0-30 22-30t22 30v42q-22 12-44 0z" [attr.fill]="each.hairColour" />
          }
          <path d="M-34 0q-2-54 15-88q19-12 38 0q17 34 15 88z" [attr.fill]="each.robe" />
          <path d="M-19-88q26 34 48 88h-13q-14-46-41-72z" [attr.fill]="each.sash" />
          <path d="M-34 0q34 9 68 0l-.5-9q-33 9-67 0z" [attr.fill]="each.sash" />
          <path
            d="M-20-80q-13 26 2 42q10 7 18 6M20-80q13 26-2 42q-10 7-18 6"
            fill="none"
            [attr.stroke]="each.robe"
            stroke-width="13"
            stroke-linecap="round"
          />
          <path
            d="M-20-80q-13 26 2 42M20-80q13 26-2 42"
            fill="none"
            stroke="#000"
            stroke-opacity=".12"
            stroke-width="1.500"
          />
          <circle cx="-3" cy="-32" r="6" [attr.fill]="each.skin" />
          <circle cx="4" cy="-32" r="6" [attr.fill]="each.skin" />
          <path d="M-6-104h12v18q-6 5-12 0z" [attr.fill]="each.skin" />
          <ellipse cx="0" cy="-124" rx="19.500" ry="22" [attr.fill]="each.skin" />
          @switch (each.hair) {
            @case ('bald') {
              <path
                d="M-20-122q-4-10 2-17M20-122q4-10-2-17"
                fill="none"
                [attr.stroke]="each.hairColour"
                stroke-width="6"
                stroke-linecap="round"
              />
              <path d="M-9-113q9-7 18 0q-9 4-18 0" [attr.fill]="each.hairColour" />
            }
            @case ('curly') {
              @for (curl of curls; track $index) {
                <circle [attr.cx]="curl[0]" [attr.cy]="curl[1]" r="8.500" [attr.fill]="each.hairColour" />
              }
            }
            @default {
              <path d="M-21-124q-2-26 21-26t21 26q-8-13-22-14q-13 1-20 14z" [attr.fill]="each.hairColour" />
              @if (each.hair === 'bun') {
                <circle cx="0" cy="-154" r="9.500" [attr.fill]="each.hairColour" />
              }
            }
          }
          @if (each.flower) {
            <circle cx="17" cy="-141" r="6" fill="var(--color-sunshine)" />
            <circle cx="17" cy="-141" r="2.500" fill="var(--color-marigold)" />
          }
          <path
            d="M-11-123q3.500-4 7 0M4-123q3.500-4 7 0M-6-112.500q6 6 12 0"
            fill="none"
            stroke="#3b1f16"
            stroke-width="1.800"
            stroke-linecap="round"
          />
          <path
            d="M-13-116h4M9-116h4"
            stroke="var(--color-coral)"
            stroke-opacity=".55"
            stroke-width="4"
            stroke-linecap="round"
          />
          @if (each.glasses) {
            <path
              d="M-14-123a6 6 0 1012 0a6 6 0 10-12 0M2-123a6 6 0 1012 0a6 6 0 10-12 0M-2-123h4"
              fill="none"
              stroke="#3b1f16"
              stroke-width="1.500"
            />
          }
        </g>
      }
      @for (each of [236, 300]; track each) {
        @for (bead of beads; track $index) {
          <circle
            [attr.cx]="each + bead[0]"
            [attr.cy]="bead[1]"
            r="4.600"
            [attr.fill]="$index % 3 ? 'var(--color-marigold)' : 'var(--color-sunshine)'"
            stroke="#7a3b00"
            stroke-opacity=".25"
          />
        }
      }
    </svg>
  `,
})
export class FamilyScene {
  readonly light = input(false);
  readonly fit = input('xMidYMax meet');
  protected readonly ground = computed(() =>
    this.light() ? 'rgb(255 255 255 / .22)' : 'rgb(110 26 55 / .16)',
  );
  protected readonly figures = FIGURES;
  protected readonly curls = [
    [-17, -134],
    [-13, -145],
    [-3, -151],
    [9, -149],
    [17, -139],
    [19, -129],
    [-20, -126],
  ];
  /** A garland of flowers around the shoulders. */
  protected readonly beads = Array.from({ length: 13 }, (_, n) => {
    const along = n / 12;
    return [(along - 0.5) * 34, 184 + 4 * 34 * along * (1 - along)] as const;
  });
  protected readonly canopy = Array.from({ length: 31 }, (_, n) => {
    const angle = Math.PI * (1 - n / 30);
    const colours = [
      'var(--color-marigold)',
      'var(--color-rose)',
      'var(--color-sunshine)',
      'var(--color-coral)',
    ];
    return [
      268 + 246 * Math.cos(angle),
      272 - 236 * Math.pow(Math.sin(angle), 0.72) + (n % 2) * 9,
      n % 3 === 1 ? 14 : 10.5,
      colours[n % 4] ?? '',
    ] as const;
  });
  protected readonly leaves = [
    [30, 276, -24, 'var(--color-leaf)'],
    [30, 276, 22, '#5da36f'],
    [38, 278, 58, 'var(--color-leaf)'],
    [506, 276, 24, 'var(--color-leaf)'],
    [506, 276, -22, '#5da36f'],
    [498, 278, -58, 'var(--color-leaf)'],
  ] as const;
}
