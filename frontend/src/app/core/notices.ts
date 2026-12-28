import { Injectable, signal } from '@angular/core';

export interface Question {
  readonly title: string;
  readonly text: string;
  readonly action: string;
  readonly danger?: boolean;
}

/** Short messages, and questions to answer before something important happens. */
@Injectable({ providedIn: 'root' })
export class Notices {
  readonly message = signal('');
  readonly question = signal<Question | null>(null);
  private answer: (yes: boolean) => void = () => undefined;
  private timer?: ReturnType<typeof setTimeout>;

  say(message: string): void {
    this.message.set(message);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.message.set(''), 6000);
  }

  ask(question: Question): Promise<boolean> {
    this.question.set(question);
    return new Promise((resolve) => (this.answer = resolve));
  }

  reply(yes: boolean): void {
    this.question.set(null);
    this.answer(yes);
  }
}
