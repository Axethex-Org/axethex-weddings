import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Hero } from '../../shared/hero';
import { Sticker, type StickerName } from '../../shared/sticker';

const STEPS: readonly { sticker: StickerName; title: string; text: string }[] = [
  {
    sticker: 'rings',
    title: 'Create your wedding',
    text: 'Two names are enough to begin. Everything else can wait.',
  },
  {
    sticker: 'lamp',
    title: 'Discover your traditions',
    text: 'Explore ceremonies from any culture, and ask an elder about the ones you are unsure of.',
  },
  {
    sticker: 'calendar',
    title: 'Build the calendar',
    text: 'Put everything in order, and see where two things clash.',
  },
  {
    sticker: 'people',
    title: 'Share out the work',
    text: 'Agree who does what, and what each ceremony needs.',
  },
  {
    sticker: 'envelope',
    title: 'Create the invitation',
    text: 'In English, Hindi or both, for the guests of each event.',
  },
  {
    sticker: 'done',
    title: 'Invite, and see who is coming',
    text: 'Share from your own WhatsApp. Guests reply without an account.',
  },
];

@Component({
  selector: 'app-welcome',
  imports: [Hero, RouterLink, Sticker],
  template: `
    <div class="stack gap-10">
      <app-hero>
        <p class="script text-3xl text-sunshine">For every family</p>
        <h1 class="text-4xl sm:text-5xl">Traditions remembered. Celebrations perfected.</h1>
        <p class="max-w-md text-lg">
          Explore your family's wedding traditions, plan them together, and invite everyone you love.
        </p>
        <div class="row mt-2">
          <a routerLink="/sign-up" class="button button-sun">Start planning</a>
          <a routerLink="/sign-in" class="button button-clear">Sign in</a>
        </div>
      </app-hero>
      <section class="stack gap-5">
        <h2 class="text-center text-2xl sm:text-3xl">From the first decision to the last reply</h2>
        <ol class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          @for (step of steps; track step.title) {
            <li class="card flex gap-4">
              <span class="tile size-14 bg-marigold-soft"
                ><app-sticker [name]="step.sticker" size="size-9"
              /></span>
              <div>
                <h3 class="text-lg">{{ step.title }}</h3>
                <p>{{ step.text }}</p>
              </div>
            </li>
          }
        </ol>
      </section>
      <section class="rounded-hero bg-rose-soft p-6 text-center sm:p-10">
        <h2 class="text-2xl">Your family has the last word</h2>
        <p class="mx-auto mt-2 max-w-2xl">
          Suggestions come from AI. It knows a lot, and says when it isn't sure. Every detail is marked as a
          suggestion until someone in your family confirms it, and nothing is ever called required.
        </p>
      </section>
    </div>
  `,
})
export class Welcome {
  protected readonly steps = STEPS;
}
