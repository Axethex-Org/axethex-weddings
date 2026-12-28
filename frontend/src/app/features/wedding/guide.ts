import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';

import { Api } from '../../core/api';
import { Sender } from '../../core/form';
import { load } from '../../core/loaded';
import type { Allowance, Draft } from '../../core/models';
import { WeddingStore } from './wedding-store';

export interface Request {
  readonly kind: Draft['kind'];
  readonly note?: string;
  readonly ceremony_id?: string;
  readonly language?: 'en' | 'hi';
  readonly search?: boolean;
}

const LOOK_EVERY = 2000;

/** Requests to Wedding Guide. It only suggests, and every page works without it. */
@Injectable()
export class Guide {
  private readonly api = inject(Api);
  private readonly path = `${inject(WeddingStore).path}/ai/drafts`;
  private timer?: ReturnType<typeof setTimeout>;
  private gone = false;
  readonly sender = new Sender();
  readonly drafts = signal<Draft[]>([]);
  readonly allowance = load(() => this.api.get<Allowance>('/me/ai-allowance'));
  readonly left = computed(() => {
    const allowance = this.allowance.value();
    return allowance?.limit ? Math.max(0, allowance.limit - allowance.used) : null;
  });

  constructor() {
    void this.look();
    inject(DestroyRef).onDestroy(() => {
      this.gone = true;
      clearTimeout(this.timer);
    });
  }

  /** The newest draft of a kind, and for one ceremony if that matters. */
  latest(kind: Draft['kind'], ceremonyId: string | null = null): Draft | undefined {
    return this.drafts().find((each) => each.kind === kind && each.ceremony_id === ceremonyId);
  }

  async ask(request: Request): Promise<void> {
    await this.sender.run(async () => {
      const old = this.latest(request.kind, request.ceremony_id ?? null);
      const draft = await this.api.post<Draft>(this.path, request);
      this.drafts.update((all) => [draft, ...all]);
      if (old) await this.clear(old);
      this.wait();
    });
  }

  async clear(draft: Draft): Promise<void> {
    this.drafts.update((all) => all.filter((each) => each.id !== draft.id));
    await this.api.delete(`${this.path}/${draft.id}`);
  }

  /** Look for answers, and look again while any are on their way. */
  async look(): Promise<void> {
    try {
      this.drafts.set(await this.api.get<Draft[]>(this.path));
    } catch {
      // The page says so itself if the site can't be reached.
    }
    if (this.drafts().some((each) => each.status === 'pending')) this.wait();
    else void this.allowance.reload();
  }

  private wait(): void {
    clearTimeout(this.timer);
    if (!this.gone) this.timer = setTimeout(() => void this.look(), LOOK_EVERY);
  }
}
