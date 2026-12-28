import { Component, inject, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { Api } from '../../core/api';
import { Sender } from '../../core/form';
import type { FilePreview, GuestList } from '../../core/models';
import { Notices } from '../../core/notices';
import { saveFile } from '../../core/save-file';
import { Dialog } from '../../shared/dialog';
import { Icon } from '../../shared/icon';
import { WeddingStore } from '../wedding/wedding-store';

const EXAMPLE = 'name,adults,children,group,language,phone\nExample household,2,1,Friends,English,\n';

/** Add households from a CSV file, after seeing what's in it. */
@Component({
  selector: 'app-import-guests',
  imports: [Dialog, FormsModule, Icon],
  template: `
    <app-dialog heading="Add guests from a file" (closed)="closed.emit()">
      <p>
        Use a CSV file from Excel or Google Sheets, with a line for each household. The columns are name,
        adults, children, group, language and phone. Only the name is needed.
      </p>
      <button type="button" class="button button-small self-start" (click)="example()">
        <app-icon name="download" /> Get an example file
      </button>
      <label class="field">
        Country code for numbers without one
        <input
          class="input"
          name="code"
          inputmode="numeric"
          maxlength="5"
          placeholder="For example: 91"
          [(ngModel)]="code"
          (ngModelChange)="look()"
        />
      </label>
      <label class="field">
        Your file
        <input class="input" type="file" accept=".csv,text/csv,text/plain" (change)="open($event)" />
      </label>
      @if (preview(); as found) {
        <div role="status" class="rounded-2xl bg-ivory p-4">
          <p class="font-semibold">
            {{ found.ready }} ready to add{{
              found.duplicates ? ', ' + found.duplicates + ' already on your list' : ''
            }}{{ found.with_problems ? ', ' + found.with_problems + ' with problems' : '' }}
          </p>
        </div>
        <ul
          class="max-h-64 divide-y divide-line overflow-y-auto rounded-xl border border-line px-3"
          tabindex="0"
          aria-label="Households in the file"
        >
          @for (row of found.rows; track row.line) {
            <li class="py-2 text-sm">
              <strong class="break-words">{{ row.name || 'Line ' + row.line }}</strong>
              <span class="text-muted">
                {{ row.adults + row.children }} {{ row.adults + row.children === 1 ? 'person' : 'people'
                }}{{ row.group ? ', ' + row.group : '' }}</span
              >
              @if (row.duplicate && !row.problems.length) {
                <span class="block font-semibold">Same name or number as another</span>
              }
              @for (problem of row.problems; track problem) {
                <span class="block font-semibold text-danger">Line {{ row.line }}: {{ problem }}</span>
              }
            </li>
          }
        </ul>
        @if (found.duplicates) {
          <label class="choice">
            <input type="checkbox" name="both" [(ngModel)]="both" /> Add the ones already on your list too
          </label>
        }
        <button
          type="button"
          class="button button-main self-start"
          [disabled]="sender.busy() || !adding()"
          (click)="add()"
        >
          Add {{ adding() }} {{ adding() === 1 ? 'household' : 'households' }}
        </button>
      }
      @if (sender.error(); as error) {
        <p class="problem" role="alert">{{ error }}</p>
      }
    </app-dialog>
  `,
})
export class ImportGuests {
  readonly closed = output();
  readonly saved = output<GuestList>();
  private readonly api = inject(Api);
  private readonly notices = inject(Notices);
  private readonly path = `${inject(WeddingStore).path}/guests/import`;
  protected readonly sender = new Sender();
  protected readonly preview = signal<FilePreview | null>(null);
  protected readonly code = signal('');
  protected readonly both = signal(false);
  private text = '';

  protected example(): void {
    saveFile('guest-list-example.csv', EXAMPLE, 'text/csv');
  }

  protected adding(): number {
    const found = this.preview();
    return found ? found.ready + (this.both() ? found.duplicates : 0) : 0;
  }

  protected async open(event: Event): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.[0];
    this.text = file ? await file.text() : '';
    await this.look();
  }

  private body(): { text: string; country_code: string } {
    return { text: this.text, country_code: this.code().replace(/\D/g, '') };
  }

  protected async look(): Promise<void> {
    if (!this.text) return;
    this.preview.set(null);
    await this.sender.run(async () =>
      this.preview.set(await this.api.post<FilePreview>(`${this.path}/preview`, this.body())),
    );
  }

  protected async add(): Promise<void> {
    const body = { ...this.body(), include_duplicates: this.both() };
    await this.sender.run(async () => {
      const done = await this.api.post<{ added: number; guests: GuestList }>(this.path, body);
      this.saved.emit(done.guests);
      this.notices.say(`Added ${done.added}.`);
      this.closed.emit();
    });
  }
}
