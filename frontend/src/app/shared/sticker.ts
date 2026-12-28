import { Component, computed, input } from '@angular/core';

const SKY = '#7cd0f8';
const CORAL = 'var(--color-coral)';
const SUN = 'var(--color-sunshine)';
const MINT = 'var(--color-mint)';
const PINK = '#e67bb8';
const WHITE = '#fff';

/** Each part of a picture is its shape and its fill. Parts without a fill are only lines. */
type Part = readonly [shape: string, fill?: string];

/** Colourful pictures on a 48 by 48 grid, for topics. Controls use the plain icons. */
const STICKERS = {
  lamp: [
    ['M24 6q8 8 0 17q-8-9 0-17z', SUN],
    ['M5 26h38q-2 13-19 13T5 26z', CORAL],
    ['M16 39h16v4H16z', CORAL],
    ['M12 31h24'],
  ],
  flower: [
    [
      'M24 5a7 7 0 016 10a7 7 0 0111 8a7 7 0 01-6 12a7 7 0 01-11 6a7 7 0 01-11-6A7 7 0 017 23a7 7 0 0111-8a7 7 0 016-10z',
      SUN,
    ],
    ['M24 31a7 7 0 100-14 7 7 0 000 14z', CORAL],
  ],
  envelope: [
    ['M7 13h34a3 3 0 013 3v21a3 3 0 01-3 3H7a3 3 0 01-3-3V16a3 3 0 013-3z', WHITE],
    ['M5 15l19 14 19-14'],
    ['M24 23c-5-4-8-6-8-10a4 4 0 018-1a4 4 0 018 1c0 4-3 6-8 10z', CORAL],
  ],
  rings: [
    ['M18 43a13 13 0 100-26 13 13 0 000 26z'],
    ['M31 43a13 13 0 100-26 13 13 0 000 26z'],
    ['M13 6h10l3 5-8 7-8-7z', SKY],
  ],
  elder: [
    ['M8 44c0-12 6-17 16-17s16 5 16 17z', PINK],
    ['M24 28a10 10 0 100-20 10 10 0 000 20z', SUN],
    ['M14 16c1-8 6-11 10-11s9 3 10 11c-6-4-14-4-20 0z', WHITE],
    ['M24 7a4 4 0 100-6', WHITE],
  ],
  home: [
    ['M24 6L4 24h6v15a3 3 0 003 3h22a3 3 0 003-3V24h6z', SKY],
    ['M19 42V31a2 2 0 012-2h6a2 2 0 012 2v11', SUN],
  ],
  tasks: [
    ['M12 10h24a4 4 0 014 4v25a4 4 0 01-4 4H12a4 4 0 01-4-4V14a4 4 0 014-4z', WHITE],
    ['M19 5h10a2 2 0 012 2v6a2 2 0 01-2 2H19a2 2 0 01-2-2V7a2 2 0 012-2z', SKY],
    ['M24 38a9 9 0 100-18 9 9 0 000 18z', MINT],
    ['M20 29l3 3 5-6'],
  ],
  people: [
    ['M3 38c0-8 3-12 8-12s8 4 8 12z', SKY],
    ['M11 24a5 5 0 100-10 5 5 0 000 10z', SKY],
    ['M29 38c0-8 3-12 8-12s8 4 8 12z', CORAL],
    ['M37 24a5 5 0 100-10 5 5 0 000 10z', CORAL],
    ['M12 42c0-11 5-16 12-16s12 5 12 16z', SUN],
    ['M24 24a7 7 0 100-14 7 7 0 000 14z', SUN],
  ],
  bell: [
    ['M19 37a5 5 0 0010 0z', CORAL],
    ['M24 6a12 12 0 0112 12c0 12 6 19 6 19H6s6-7 6-19A12 12 0 0124 6z', SUN],
  ],
  calendar: [
    ['M10 9h28a4 4 0 014 4v25a4 4 0 01-4 4H10a4 4 0 01-4-4V13a4 4 0 014-4z', WHITE],
    ['M10 9h28a4 4 0 014 4v6H6v-6a4 4 0 014-4z', CORAL],
    ['M15 5v7M33 5v7M15 27h.01M24 27h.01M33 27h.01M15 35h.01M24 35h.01'],
  ],
  stay: [['M10 18h10a4 4 0 014 4v5H10z', WHITE], ['M5 27h32a6 6 0 016 6v3H5z', SKY], ['M5 11v31M43 36v6']],
  food: [['M5 23h38c0 11-8 18-19 18S5 34 5 23z', CORAL], ['M18 16c-3-3 3-5 0-9M29 16c-3-3 3-5 0-9M12 31h24']],
  packing: [
    ['M18 11V9a4 4 0 014-4h4a4 4 0 014 4v2'],
    ['M10 23a12 12 0 0112-12h4a12 12 0 0112 12v16a4 4 0 01-4 4H14a4 4 0 01-4-4z', SUN],
    ['M15 30h18v9a4 4 0 01-4 4H19a4 4 0 01-4-4z', CORAL],
    ['M18 21h12'],
  ],
  money: [
    ['M31 42a12 12 0 100-24 12 12 0 000 24z', MINT],
    ['M18 30a13 13 0 100-26 13 13 0 000 26z', SUN],
    ['M18 11v12M14 14h6M16 20h6'],
  ],
  chat: [
    ['M20 18h20a4 4 0 014 4v11a4 4 0 01-4 4v6l-7-6H20z', CORAL],
    ['M9 7h22a5 5 0 015 5v12a5 5 0 01-5 5H17l-8 7v-7a5 5 0 01-5-5V12a5 5 0 015-5z', SKY],
    ['M13 18h.01M20 18h.01M27 18h.01'],
  ],
  idea: [
    ['M21 6l4 13 13 4-13 4-4 13-4-13-13-4 13-4z', SUN],
    ['M38 5l1.500 4.500L44 11l-4.500 1.500L38 17l-1.500-4.500L32 11l4.500-1.500z', CORAL],
    ['M38 33l1.500 4 4 1.500-4 1.500-1.500 4-1.500-4-4-1.500 4-1.500z', MINT],
  ],
  done: [['M24 43a19 19 0 100-38 19 19 0 000 38z', MINT], ['M15 25l7 7 12-14']],
  question: [['M24 43a19 19 0 100-38 19 19 0 000 38z', SUN], ['M18 19a6 6 0 1110 4c-2 2-4 3-4 6M24 35h.01']],
} as const satisfies Record<string, readonly Part[]>;

export type StickerName = keyof typeof STICKERS;

/** A picture of a place or topic. It's decoration: the words beside it say the same. */
@Component({
  selector: 'app-sticker',
  host: { class: 'inline-flex shrink-0', 'aria-hidden': 'true' },
  template: `<svg
    viewBox="0 0 48 48"
    [class]="size()"
    fill="none"
    stroke="var(--color-ink)"
    stroke-width="2.75"
    stroke-linecap="round"
    stroke-linejoin="round"
  >
    @for (part of parts(); track $index) {
      <path [attr.d]="part[0]" [attr.fill]="part[1] ?? 'none'" />
    }
  </svg>`,
})
export class Sticker {
  readonly name = input.required<StickerName>();
  readonly size = input('size-7');
  protected readonly parts = computed<readonly Part[]>(() => STICKERS[this.name()]);
}
