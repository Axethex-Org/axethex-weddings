import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

import { weddingDates } from '../../core/dates';
import { Avatar } from '../../shared/avatar';
import { Garland } from '../../shared/garland';
import { Icon } from '../../shared/icon';
import { Sticker, type StickerName } from '../../shared/sticker';
import { Waiting } from '../../shared/waiting';
import { WeddingStore } from './wedding-store';

interface Page {
  readonly path: string;
  readonly name: string;
  readonly icon: StickerName;
  readonly planners?: boolean;
}

const PAGES: readonly Page[] = [
  { path: '.', name: 'Home', icon: 'home' },
  { path: 'traditions', name: 'Traditions', icon: 'lamp' },
  { path: 'calendar', name: 'Calendar', icon: 'calendar' },
  { path: 'people', name: 'People', icon: 'people' },
  { path: 'preparations', name: 'Prepare', icon: 'tasks' },
  { path: 'invitations', name: 'Invite', icon: 'envelope', planners: true },
  { path: 'guests', name: 'Guests', icon: 'flower' },
];

/** The frame around every page of a wedding. */
@Component({
  selector: 'app-wedding-shell',
  imports: [Avatar, Garland, Icon, RouterLink, RouterLinkActive, RouterOutlet, Sticker, Waiting],
  providers: [WeddingStore],
  template: `
    @if (ready(); as wedding) {
      <div class="stack gap-5">
        <div class="no-print relative isolate overflow-hidden rounded-hero bg-maroon text-white shadow-card">
          <app-garland class="absolute inset-x-0 top-0 -z-10 h-12" [loops]="10" />
          <div class="flex flex-wrap items-end justify-between gap-3 px-5 pt-14 pb-4 sm:px-7">
            <div class="min-w-0">
              <a routerLink="/weddings" class="link link-light inline-flex items-center text-sm"
                ><app-icon name="back" /> Your weddings</a
              >
              <p class="font-display text-3xl leading-tight font-black break-words sm:text-4xl">
                {{ wedding.partner_one }} & {{ wedding.partner_two }}
              </p>
              <p class="text-sm sm:text-base">
                {{ dates(wedding)
                }}{{ wedding.locations?.length ? ' · ' + wedding.locations?.join(', ') : '' }}
              </p>
            </div>
            <div class="flex -space-x-2" aria-hidden="true">
              @for (person of store.members().slice(0, 5); track person.user_id) {
                <app-avatar [name]="person.display_name" [colour]="person.colour" />
              }
            </div>
          </div>
        </div>
        <nav
          aria-label="Wedding"
          class="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface px-0.5 shadow-[0_-6px_20px_rgb(11_30_75/0.08)] sm:static sm:rounded-full sm:border-0 sm:p-1.5 sm:shadow-card"
        >
          <ul class="flex justify-between sm:justify-start sm:gap-1">
            @for (page of pages(); track page.path) {
              <li class="min-w-0 flex-1 sm:flex-none">
                <a
                  [routerLink]="page.path"
                  routerLinkActive="bg-rose-soft text-rose"
                  [routerLinkActiveOptions]="{ exact: true }"
                  ariaCurrentWhenActive="page"
                  class="flex flex-col items-center gap-0.5 rounded-xl py-2 font-display text-[0.65rem] font-extrabold hover:text-rose min-[25rem]:text-[0.7rem] sm:flex-row sm:rounded-full sm:px-2.5 sm:text-sm lg:gap-2 lg:px-4"
                >
                  <app-sticker [name]="page.icon" size="size-6" /> {{ page.name }}
                </a>
              </li>
            }
          </ul>
        </nav>
        <router-outlet />
      </div>
    } @else {
      <app-waiting [on]="store.wedding.value() ? store.people : store.wedding" />
      @if (store.wedding.error()) {
        <a routerLink="/weddings" class="link mt-4 inline-block">Go to your weddings</a>
      }
    }
  `,
})
export class WeddingShell {
  protected readonly store = inject(WeddingStore);
  /** Forms start from the list of members, so pages wait for it too. */
  protected readonly ready = computed(() =>
    this.store.people.value() ? this.store.wedding.value() : undefined,
  );
  protected readonly pages = computed(() => PAGES.filter((page) => !page.planners || this.store.plans()));
  protected readonly dates = weddingDates;
}
