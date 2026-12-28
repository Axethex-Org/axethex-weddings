import { DestroyRef, Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import { Api, ApiError } from '../../core/api';
import { Loaded } from '../../core/loaded';
import type { Person, Wedding } from '../../core/models';
import { Notices } from '../../core/notices';
import { Session } from '../../core/session';

const CHECK_EVERY = 5000;

/** The open wedding, its people, and a regular check for changes others make. */
@Injectable()
export class WeddingStore {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly notices = inject(Notices);
  private readonly session = inject(Session);
  readonly id = inject(ActivatedRoute).snapshot.paramMap.get('weddingId') ?? '';
  readonly path = `/weddings/${this.id}`;
  private readonly revision = signal(0);
  private gone = false;

  readonly wedding = this.live(() => this.api.get<Wedding>(this.path));
  readonly people = this.live(() => this.api.get<Person[]>(`${this.path}/members`));
  readonly members = computed(() => (this.people.value() ?? []).filter((each) => each.status === 'active'));
  readonly me = computed(() => this.session.userId() ?? '');
  readonly organises = computed(() => this.wedding.value()?.my_role === 'organiser');
  readonly plans = computed(() => this.organises() || this.wedding.value()?.my_role === 'coordinator');
  private readonly names = computed(
    () => new Map((this.people.value() ?? []).map((each) => [each.user_id, each.display_name])),
  );

  constructor() {
    const check = () => void this.check();
    const timer = setInterval(check, CHECK_EVERY);
    document.addEventListener('visibilitychange', check);
    inject(DestroyRef).onDestroy(() => {
      this.gone = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    });
  }

  /** Fetch something now, and again whenever the wedding changes. */
  live<T>(fetch: () => Promise<T>): Loaded<T> {
    const loaded = new Loaded(fetch);
    effect(() => {
      this.revision();
      untracked(() => void loaded.reload());
    });
    return loaded;
  }

  /** Return someone's name, or "You". */
  name(userId: string | null | undefined): string {
    return userId === this.me() ? 'You' : (this.names().get(userId ?? '') ?? 'Former member');
  }

  /** The same, for the middle of a sentence. */
  who(userId: string | null | undefined): string {
    return userId === this.me() ? 'you' : this.name(userId);
  }

  person(userId: string): Person | undefined {
    return this.people.value()?.find((each) => each.user_id === userId);
  }

  /** Look for changes now. A hidden tab doesn't ask. */
  async check(): Promise<void> {
    if (document.hidden || this.gone) return;
    try {
      const { revision } = await this.api.get<{ revision: number }>(`${this.path}/revision`);
      this.revision.set(revision);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) await this.leave();
    }
  }

  private async leave(): Promise<void> {
    if (this.gone) return;
    this.gone = true;
    this.notices.say("That wedding isn't open to you any more.");
    await this.router.navigate(['/weddings']);
  }
}
