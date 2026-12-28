import { Component, computed, input } from '@angular/core';

const COLOURS: Record<string, string> = {
  violet: 'bg-violet text-white',
  coral: 'bg-coral text-ink',
  sunshine: 'bg-sunshine text-ink',
  mint: 'bg-mint text-ink',
};

/** Someone's initials in their colour. Their name is always shown nearby. */
@Component({
  selector: 'app-avatar',
  host: { class: 'inline-flex shrink-0', 'aria-hidden': 'true' },
  template: `<span
    class="inline-flex size-9 items-center justify-center rounded-full font-display text-sm font-extrabold ring-2 ring-white {{
      style()
    }}"
    >{{ initials() }}</span
  >`,
})
export class Avatar {
  readonly name = input.required<string>();
  readonly colour = input('violet');
  protected readonly style = computed(() => COLOURS[this.colour()] ?? COLOURS['violet']);
  protected readonly initials = computed(() => {
    const words = this.name().trim().split(/\s+/);
    const picked = words.length > 1 ? [words[0], words.at(-1)] : words;
    return picked
      .map((word) => Array.from(word ?? '')[0] ?? '')
      .join('')
      .toUpperCase();
  });
}
