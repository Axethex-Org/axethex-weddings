import { type WritableSignal, linkedSignal, signal, untracked } from '@angular/core';
import type { AbstractControl } from '@angular/forms';

import { ApiError, explain } from './api';

/** Sends a form once at a time, and keeps the error to show. */
export class Sender {
  readonly busy = signal(false);
  readonly error = signal('');

  /** Run an action. Returns whether it worked. */
  async run(action: () => Promise<unknown>): Promise<boolean> {
    if (this.busy()) return false;
    this.busy.set(true);
    this.error.set('');
    try {
      await action();
      return true;
    } catch (error) {
      this.error.set(explain(error));
      return false;
    } finally {
      this.busy.set(false);
    }
  }
}

/**
 * A field that starts from something on the page, once. Pages refresh themselves while a
 * form is open, and that must never undo what someone is typing.
 */
export function startingWith<T>(from: () => T): WritableSignal<T> {
  return linkedSignal({ source: () => null, computation: () => untracked(from) });
}

/** Return the newer version when someone else saved first, or rethrow any other error. */
export function newerVersion<T>(error: unknown): T {
  if (error instanceof ApiError && error.status === 409 && hasVersion(error.details)) {
    return error.details as T;
  }
  throw error;
}

function hasVersion(value: unknown): boolean {
  return typeof value === 'object' && value !== null && 'version' in value;
}

/** Show a form's problems, and return whether it can be sent. */
export function ready(form: AbstractControl): boolean {
  form.markAllAsTouched();
  return form.valid;
}
