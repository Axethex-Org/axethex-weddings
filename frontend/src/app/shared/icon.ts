import { Component, computed, input } from '@angular/core';

/** Line icons on a 24 by 24 grid. They sit beside words, or in a button with a label. */
const PATHS = {
  add: 'M12 5v14M5 12h14',
  back: 'M15 5l-7 7 7 7',
  bell: 'M6 10a6 6 0 1112 0c0 5 2 6 2 6H4s2-1 2-6M10 20h4',
  bin: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  check: 'M5 12l5 5 9-10',
  close: 'M6 6l12 12M18 6L6 18',
  down: 'M12 5v14M6 13l6 6 6-6',
  download: 'M12 4v11M7 11l5 5 5-5M5 20h14',
  edit: 'M5 19l1-4L16 5l3 3L9 18z',
  flag: 'M6 21V4h11l-2 4 2 4H6',
  copy: 'M8 8V4h12v12h-4M4 8h12v12H4z',
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  list: 'M5 7l1.500 1.500L9 6M5 16l1.500 1.500L9 15M12 7.500h7M12 16.500h7',
  lock: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 017 0v3',
  people:
    'M9 11a3.500 3.500 0 100-7 3.500 3.500 0 000 7M3 20c0-4 3-6 6-6s6 2 6 6M16 4.500a3.500 3.500 0 010 6M18 14.500c2 .800 3 2.500 3 5.500',
  pin: 'M12 21s7-6 7-11a7 7 0 10-14 0c0 5 7 11 7 11M12 12a2 2 0 100-4 2 2 0 000 4',
  spark: 'M12 4l1.800 5.200L19 11l-5.200 1.800L12 18l-1.800-5.200L5 11l5.200-1.800zM19 17v4M17 19h4',
  print: 'M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z',
  send: 'M4 12l16-8-6 16-3-6z',
  up: 'M12 19V5M6 11l6-6 6 6',
} as const;

export type IconName = keyof typeof PATHS;

@Component({
  selector: 'app-icon',
  host: { class: 'inline-flex shrink-0', 'aria-hidden': 'true' },
  template: `<svg
    viewBox="0 0 24 24"
    class="size-5"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
  >
    <path [attr.d]="path()" />
  </svg>`,
})
export class Icon {
  readonly name = input.required<IconName>();
  protected readonly path = computed(() => PATHS[this.name()]);
}
