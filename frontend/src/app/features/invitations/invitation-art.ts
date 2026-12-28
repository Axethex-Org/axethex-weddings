import { Component, input } from '@angular/core';

import type { InvitationWords } from '../../core/models';
import { Garland } from '../../shared/garland';

/** The picture at the top of an invitation. It uses no religious symbols unless a family adds them in words. */
@Component({
  selector: 'app-invitation-art',
  imports: [Garland],
  host: { class: 'pointer-events-none block', 'aria-hidden': 'true' },
  template: `
    @switch (design()) {
      @case ('garland') {
        <app-garland class="h-20" [loops]="4" />
      }
      @case ('arch') {
        <svg viewBox="0 0 400 96" class="block w-full" preserveAspectRatio="xMidYMin slice">
          <path
            d="M0 0h400v96h-14c0-14-10-20-22-22c-2-16-16-24-32-22c-8-16-26-22-44-16c-14-14-34-20-50-14c-10-8-24-14-38-18c-14 4-28 10-38 18c-16-6-36 0-50 14c-18-6-36 0-44 16c-16-2-30 6-32 22c-12 2-22 8-22 22H0z"
            fill="currentColor"
          />
          <path
            d="M20 96c0-14 8-17 20-19c2-16 16-24 32-22c8-16 26-22 44-16c14-14 34-19 48-13c10-8 22-13 36-17c14 4 26 9 36 17c14-6 34-1 48 13c18-6 36 0 44 16c16-2 30 6 32 22c12 2 20 5 20 19"
            fill="none"
            stroke="var(--color-marigold)"
            stroke-width="2.5"
          />
          @for (x of [16, 46, 354, 384]; track x) {
            <g [attr.transform]="'translate(' + x + ' 20)'">
              @for (turn of [0, 60, 120, 180, 240, 300]; track turn) {
                <ellipse
                  cy="-7"
                  rx="4"
                  ry="6.5"
                  fill="var(--color-sunshine)"
                  [attr.transform]="'rotate(' + turn + ')'"
                />
              }
              <circle r="3.500" fill="var(--color-marigold)" />
            </g>
          }
        </svg>
      }
      @case ('lanterns') {
        <svg viewBox="0 0 400 120" class="block w-full" preserveAspectRatio="xMidYMin slice">
          @for (lantern of lanterns; track lantern.x) {
            <path [attr.d]="'M' + lantern.x + ' 0V' + lantern.y" stroke="currentColor" stroke-width="1.500" />
            <g [attr.transform]="'translate(' + lantern.x + ' ' + lantern.y + ')'">
              <circle cy="20" r="26" fill="var(--color-sunshine)" fill-opacity=".25" />
              <path d="M-9 4H9L5 0H-5z" fill="currentColor" />
              <path d="M-9 4H9C18 14 18 28 9 38H-9C-18 28-18 14-9 4z" fill="var(--color-marigold)" />
              <path
                d="M0 4v34M-5 4c-6 10-6 24 0 34M5 4c6 10 6 24 0 34"
                fill="none"
                stroke="#fff"
                stroke-opacity=".7"
              />
              <path d="M-7 38H7V42H-7zM0 42v10" fill="currentColor" stroke="currentColor" />
            </g>
          }
        </svg>
      }
      @default {
        <div class="stripe"></div>
      }
    }
  `,
})
export class InvitationArt {
  readonly design = input.required<InvitationWords['design']>();
  protected readonly lanterns = [
    { x: 40, y: 46 },
    { x: 104, y: 20 },
    { x: 200, y: 8 },
    { x: 296, y: 20 },
    { x: 360, y: 46 },
  ];
}
