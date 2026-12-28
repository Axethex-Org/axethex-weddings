import { Component, input, output } from '@angular/core';

/** Shown when someone else saved first, so nobody's work is lost silently. */
@Component({
  selector: 'app-newer',
  template: `
    <div role="alert" class="stack rounded-xl bg-sunshine-soft p-4">
      <p class="font-semibold">Someone saved a newer version while you were editing.</p>
      <dl class="text-sm">
        @for (row of rows(); track row[0]) {
          <div class="flex gap-2">
            <dt class="text-ink">{{ row[0] }}:</dt>
            <dd class="font-semibold break-words">{{ row[1] || 'empty' }}</dd>
          </div>
        }
      </dl>
      <div class="row">
        <button type="button" class="button button-small" (click)="useTheirs.emit()">
          Use the newer version
        </button>
        <button type="button" class="button button-small" (click)="keepMine.emit()">Save mine instead</button>
      </div>
    </div>
  `,
})
export class Newer {
  readonly rows = input.required<readonly (readonly [string, string | null | undefined])[]>();
  readonly useTheirs = output();
  readonly keepMine = output();
}
