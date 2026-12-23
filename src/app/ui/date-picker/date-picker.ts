import {
  ChangeDetectionStrategy,
  Component,
  computed,
  forwardRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import {
  NgpDatePicker,
  NgpDatePickerCell,
  NgpDatePickerCellRender,
  NgpDatePickerDateButton,
  NgpDatePickerGrid,
  NgpDatePickerLabel,
  NgpDatePickerNextMonth,
  NgpDatePickerPreviousMonth,
  NgpDatePickerRowRender,
} from 'ng-primitives/date-picker';
import { NgpPopover, NgpPopoverTrigger } from 'ng-primitives/popover';

import { TranslateService } from '@ngx-translate/core';
import { Icon } from '../icon/icon';
import { Input } from '../input/input';

/** «2026-11-30» ↔ medianoche local de ese día, que es como trabaja el adaptador nativo del primitivo. */
const toDate = (iso: string) => {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month - 1, day);
};
const toIso = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/** Acepta «30/11/2026», «30-11-26», «2026-11-30»; devuelve la fecha ISO o null si no es una fecha real. */
export function parseDate(text: string): string | null {
  const value = text.trim();
  let year: number;
  let month: number;
  let day: number;
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(value);
  const local = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(value);
  if (iso) {
    [year, month, day] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  } else if (local) {
    [day, month, year] = [Number(local[1]), Number(local[2]), Number(local[3])];
    if (year < 100) {
      year += 2000;
    }
  } else {
    return null;
  }
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
    ? toIso(date)
    : null;
}

/**
 * Fecha (paso 1.18, editor de factura). Se escribe en el campo («30/11/2026») o se elige en un calendario
 * con los primitivos `ngpDatePicker` y `ngpPopover` de Angular Primitives: rejilla con flechas, Inicio/Fin y Re Pág/Av
 * Pág, semana que empieza en lunes y nombres en el idioma de la interfaz. El valor es la fecha ISO del contrato.
 *
 *   <app-date-picker formControlName="issueDate" />
 */
@Component({
  selector: 'app-date-picker',
  imports: [
    Icon,
    Input,
    NgpDatePicker,
    NgpDatePickerCell,
    NgpDatePickerCellRender,
    NgpDatePickerDateButton,
    NgpDatePickerGrid,
    NgpDatePickerLabel,
    NgpDatePickerNextMonth,
    NgpDatePickerPreviousMonth,
    NgpDatePickerRowRender,
    NgpPopover,
    NgpPopoverTrigger,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => DatePicker), multi: true },
  ],
  host: { class: 'relative flex' },
  template: `
    <input
      appInput
      class="pr-10"
      inputmode="numeric"
      autocomplete="off"
      [placeholder]="placeholder()"
      [value]="text()"
      [disabled]="disabled()"
      (input)="text.set($any($event.target).value)"
      (blur)="commit()"
      (keydown.enter)="commit()"
    />
    <button
      type="button"
      class="absolute right-0.5 top-0.5 grid size-9 cursor-pointer place-items-center rounded-r text-text-2 hover:bg-surface-2 disabled:cursor-default"
      [disabled]="disabled()"
      [attr.aria-label]="openLabel()"
      [ngpPopoverTrigger]="calendar"
      ngpPopoverTriggerPlacement="bottom-end"
      [ngpPopoverTriggerOffset]="4"
      #trigger="ngpPopoverTrigger"
    >
      <app-icon name="lucideCalendar" />
    </button>

    <ng-template #calendar>
      <div
        ngpPopover
        class="absolute z-40 origin-(--ngp-popover-transform-origin) rounded-lg border border-border bg-surface p-3 text-text shadow-pop data-enter:animate-overlay-in data-exit:animate-overlay-out"
      >
        <div
          ngpDatePicker
          [ngpDatePickerDate]="selected()"
          [ngpDatePickerFocusedDate]="focused()"
          [ngpDatePickerFirstDayOfWeek]="1"
          (ngpDatePickerDateChange)="pick($event); trigger.hide()"
          (ngpDatePickerFocusedDateChange)="focused.set($event)"
        >
          <div class="mb-2 flex items-center justify-between gap-2">
            <button
              ngpDatePickerPreviousMonth
              type="button"
              class="grid size-8 cursor-pointer place-items-center rounded-r text-text-2 data-hover:bg-surface-2"
              [attr.aria-label]="previousLabel()"
            >
              <app-icon name="lucideChevronLeft" />
            </button>
            <h2 ngpDatePickerLabel class="text-body font-medium first-letter:uppercase">
              {{ monthLabel() }}
            </h2>
            <button
              ngpDatePickerNextMonth
              type="button"
              class="grid size-8 cursor-pointer place-items-center rounded-r text-text-2 data-hover:bg-surface-2"
              [attr.aria-label]="nextLabel()"
            >
              <app-icon name="lucideChevronRight" />
            </button>
          </div>
          <table ngpDatePickerGrid class="border-collapse text-small">
            <thead>
              <tr>
                @for (day of weekDays(); track day.long) {
                  <th scope="col" class="size-9 font-medium text-text-2" [attr.abbr]="day.long">
                    {{ day.short }}
                  </th>
                }
              </tr>
            </thead>
            <tbody>
              <tr *ngpDatePickerRowRender>
                <td *ngpDatePickerCellRender="let date" ngpDatePickerCell class="p-0.5">
                  <button
                    ngpDatePickerDateButton
                    type="button"
                    class="num grid size-8 cursor-pointer place-items-center rounded-r data-hover:bg-surface-2 data-outside-month:text-text-3 data-today:bg-mark data-today:font-semibold data-today:text-on-mark data-selected:bg-accent data-selected:text-on-accent data-disabled:cursor-default data-disabled:text-text-3 data-focus-visible:outline-2 data-focus-visible:outline-accent"
                  >
                    {{ date.getDate() }}
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </ng-template>
  `,
})
export class DatePicker implements ControlValueAccessor {
  readonly placeholder = input('dd/mm/aaaa');
  /** Nombres accesibles de los botones, ya traducidos. */
  readonly openLabel = input('');
  readonly previousLabel = input('');
  readonly nextLabel = input('');

  private readonly translate = inject(TranslateService);
  /** Idioma de la interfaz para los nombres de meses y días. */
  private readonly language = computed(() => this.translate.currentLang() ?? 'es');
  protected readonly value = signal<string | null>(null);
  protected readonly text = signal('');
  protected readonly focused = signal<Date>(new Date());
  protected readonly disabled = signal(false);
  protected readonly selected = computed(() => {
    const value = this.value();
    return value ? toDate(value) : undefined;
  });

  protected readonly monthLabel = computed(() =>
    new Intl.DateTimeFormat(this.language(), { month: 'long', year: 'numeric' }).format(
      this.focused(),
    ),
  );

  /** Lunes a domingo, con la inicial y el nombre completo (para `abbr`). */
  protected readonly weekDays = computed(() => {
    const short = new Intl.DateTimeFormat(this.language(), { weekday: 'narrow' });
    const long = new Intl.DateTimeFormat(this.language(), { weekday: 'long' });
    // 2024-01-01 fue lunes.
    return Array.from({ length: 7 }, (_, i) => {
      const day = new Date(2024, 0, 1 + i);
      return { short: short.format(day), long: long.format(day) };
    });
  });

  private onChange: (value: string | null) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  writeValue(value: string | null): void {
    this.value.set(value || null);
    this.text.set(value ? this.format(value) : '');
    if (value) {
      this.focused.set(toDate(value));
    }
  }

  registerOnChange(fn: (value: string | null) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(disabled: boolean): void {
    this.disabled.set(disabled);
  }

  protected pick(date: Date | undefined): void {
    if (!date) {
      return;
    }
    this.set(toIso(date));
  }

  /** Lo escrito: si es una fecha válida se normaliza; si no, se deja para que la validación lo marque. */
  protected commit(): void {
    this.onTouched();
    const text = this.text().trim();
    if (!text) {
      this.value.set(null);
      this.onChange(null);
      return;
    }
    const iso = parseDate(text);
    if (iso) {
      this.set(iso);
    } else {
      this.value.set(null);
      this.onChange('invalid');
    }
  }

  private set(iso: string): void {
    this.value.set(iso);
    this.text.set(this.format(iso));
    this.focused.set(toDate(iso));
    this.onChange(iso);
  }

  private format(iso: string): string {
    return new Intl.DateTimeFormat(this.language(), {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(toDate(iso));
  }
}
