import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Api } from '../../core/api';
import { weddingDates } from '../../core/dates';
import { load } from '../../core/loaded';
import type { Profile, Wedding } from '../../core/models';
import { Garland } from '../../shared/garland';
import { Hero } from '../../shared/hero';
import { Icon } from '../../shared/icon';
import { Sticker } from '../../shared/sticker';
import { Waiting } from '../../shared/waiting';

@Component({
  selector: 'app-wedding-list',
  imports: [Garland, Hero, Icon, RouterLink, Sticker, Waiting],
  template: `
    <div class="stack gap-6">
      <app-hero>
        <p class="script text-2xl text-sunshine">Traditions remembered</p>
        <h1 class="text-4xl sm:text-5xl">Your weddings</h1>
        <p>Everything your family needs, in one place.</p>
        @if (mayStart()) {
          <a routerLink="/weddings/new" class="button button-sun mt-1"><app-icon name="add" /> New wedding</a>
        }
      </app-hero>
      @if (weddings.value()) {
        <ul class="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          @for (each of shown(); track each.id) {
            <li>
              <a
                [routerLink]="['/weddings', each.id]"
                class="card card-link block h-full overflow-hidden p-0 sm:p-0"
              >
                <div class="bg-maroon pb-3"><app-garland class="h-16" [loops]="4" /></div>
                <div class="space-y-2 p-5">
                  <h2 class="text-2xl break-words">{{ each.partner_one }} & {{ each.partner_two }}</h2>
                  <p class="flex items-center gap-2">
                    <app-sticker name="calendar" size="size-5" /> {{ dates(each) }}
                  </p>
                  @if (each.locations?.length) {
                    <p class="flex items-center gap-2 text-sm text-muted">
                      <app-sticker name="home" size="size-5" /> {{ each.locations?.join(', ') }}
                    </p>
                  }
                  @if (each.status !== 'planning') {
                    <span class="badge">{{ each.status === 'archived' ? 'Archived' : 'Completed' }}</span>
                  }
                </div>
              </a>
            </li>
          }
        </ul>
        @if (!shown().length) {
          <div class="card stack items-center py-12 text-center">
            <app-sticker name="rings" size="size-20" />
            <h2 class="text-2xl">Whose wedding is it?</h2>
            @if (mayStart()) {
              <p class="max-w-md">Start with two names. Your family can work out the rest together.</p>
              <a routerLink="/weddings/new" class="button button-main">Create a wedding</a>
            } @else if (profile.value()) {
              <p class="max-w-md">
                New weddings are by invitation for now. Once you've joined one, you can start your own.
              </p>
            }
            <p class="hint max-w-md">
              Were you asked to help? Open that link again on this device, and the wedding will be here.
            </p>
          </div>
        }
        @if (archived().length) {
          <button type="button" class="link self-start text-sm" (click)="showArchived.set(!showArchived())">
            {{
              showArchived() ? 'Hide archived weddings' : 'Show archived weddings (' + archived().length + ')'
            }}
          </button>
        }
      } @else {
        <app-waiting [on]="weddings" />
      }
    </div>
  `,
})
export class WeddingList {
  private readonly api = inject(Api);
  protected readonly weddings = load(() => this.api.get<Wedding[]>('/weddings'));
  protected readonly profile = load(() => this.api.get<Profile>('/me'));
  protected readonly mayStart = computed(() => this.profile.value()?.can_start_weddings);
  protected readonly showArchived = signal(false);
  protected readonly archived = computed(() =>
    (this.weddings.value() ?? []).filter((each) => each.status === 'archived'),
  );
  protected readonly shown = computed(() =>
    (this.weddings.value() ?? []).filter((each) => this.showArchived() || each.status !== 'archived'),
  );
  protected readonly dates = weddingDates;
}
