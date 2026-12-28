import { Component, input, model } from '@angular/core';

import type { WeddingEvent } from '../../core/models';

/** Choose which events someone is invited to. */
@Component({
  selector: 'app-event-choice',
  template: `
    <fieldset class="stack gap-2">
      <legend class="mb-2 text-sm font-semibold">Invited to</legend>
      @for (event of events(); track event.id) {
        <label class="choice">
          <input type="checkbox" [checked]="chosen().includes(event.id)" (change)="toggle(event.id)" />
          {{ event.title }}
        </label>
      } @empty {
        <p class="hint">Add events to the calendar first.</p>
      }
    </fieldset>
  `,
})
export class EventChoice {
  readonly events = input.required<WeddingEvent[]>();
  readonly chosen = model.required<string[]>();

  protected toggle(id: string): void {
    this.chosen.update((all) => (all.includes(id) ? all.filter((each) => each !== id) : [...all, id]));
  }
}
