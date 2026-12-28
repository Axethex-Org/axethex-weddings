import {
  Component,
  DestroyRef,
  type ElementRef,
  afterNextRender,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';

import { Icon } from './icon';

/** A window over the page. It keeps the focus inside, and gives it back when it closes. */
@Component({
  selector: 'app-dialog',
  imports: [Icon],
  template: `
    <dialog
      #box
      [attr.aria-label]="heading()"
      class="m-auto max-h-[92dvh] w-[calc(100%-1.5rem)] max-w-xl overflow-y-auto rounded-card bg-surface p-0 text-ink shadow-2xl backdrop:bg-ink/50"
      (cancel)="$event.preventDefault(); closed.emit()"
    >
      <div class="stripe"></div>
      <div class="stack p-5 sm:p-7">
        <header class="flex items-start justify-between gap-3">
          <h2 class="pt-1.5">{{ heading() }}</h2>
          <button type="button" class="button-icon" aria-label="Close" (click)="closed.emit()">
            <app-icon name="close" />
          </button>
        </header>
        <ng-content />
      </div>
    </dialog>
  `,
})
export class Dialog {
  readonly heading = input.required<string>();
  readonly closed = output();
  private readonly box = viewChild.required<ElementRef<HTMLDialogElement>>('box');

  constructor() {
    let before: Element | null = null;
    afterNextRender(() => {
      before = document.activeElement;
      this.box().nativeElement.showModal();
    });
    inject(DestroyRef).onDestroy(() => {
      if (before instanceof HTMLElement) before.focus();
    });
  }
}
