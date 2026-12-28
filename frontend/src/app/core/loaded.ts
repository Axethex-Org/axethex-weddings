import { signal } from '@angular/core';

import { explain } from './api';

/** Something fetched for a page. A failed refresh keeps what was already there. */
export class Loaded<T> {
  readonly value = signal<T | undefined>(undefined);
  readonly error = signal('');
  private latest = 0;

  constructor(private readonly fetch: () => Promise<T>) {}

  /** Fetch it again. If several fetches overlap, the newest one wins. */
  async reload(): Promise<void> {
    const mine = ++this.latest;
    try {
      const value = await this.fetch();
      if (mine === this.latest) {
        this.value.set(value);
        this.error.set('');
      }
    } catch (error) {
      if (mine === this.latest) this.error.set(explain(error));
    }
  }
}

/** Fetch something straight away. */
export function load<T>(fetch: () => Promise<T>): Loaded<T> {
  const loaded = new Loaded(fetch);
  void loaded.reload();
  return loaded;
}
