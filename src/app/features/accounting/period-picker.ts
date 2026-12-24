import { ChangeDetectionStrategy, Component, computed, effect, inject, model } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, map, of } from 'rxjs';

import { type FiscalYear, FiscalYearsService } from '../../api';
import { todayIso } from '../../core/i18n/formatter';
import { Field } from '../../ui/field/field';
import { Select, type SelectOption } from '../../ui/select/select';
import { type Period, quarterOf } from './accounting-format';

/** Elige un ejercicio entero o uno de sus trimestres. Empieza en el último; `period` es `undefined` hasta que se sabe. */
@Component({
  selector: 'app-period-picker',
  imports: [Field, ReactiveFormsModule, Select, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'grid max-w-[380px] grid-cols-2 gap-3' },
  template: `
    <app-field [label]="'accounting.period.year' | translate">
      <app-select [formControl]="year" [options]="yearOptions()" />
    </app-field>
    <app-field [label]="'accounting.period.part' | translate">
      <app-select [formControl]="part" [options]="partOptions()" />
    </app-field>
  `,
})
export class PeriodPicker {
  readonly period = model<Period>();

  private readonly translate = inject(TranslateService);
  private readonly language = toSignal(this.translate.stream('accounting.period.year'));
  private readonly api = inject(FiscalYearsService);

  protected readonly year = new FormControl('', { nonNullable: true });
  protected readonly part = new FormControl('all', { nonNullable: true });
  private readonly chosenYear = toSignal(this.year.valueChanges, { initialValue: '' });
  private readonly chosenPart = toSignal(this.part.valueChanges, { initialValue: 'all' });

  private readonly years = rxResource({
    stream: () =>
      this.api.listFiscalYears().pipe(
        map((list) => list.items),
        catchError(() => of([] as FiscalYear[])),
      ),
  });
  protected readonly yearOptions = computed<SelectOption<string>[]>(() =>
    (this.years.value() ?? []).map(({ year }) => ({ value: String(year), label: String(year) })),
  );
  protected readonly partOptions = computed<SelectOption<string>[]>(() => {
    this.language();
    return ['all', '0', '1', '2', '3'].map((value) => ({
      value,
      label: this.translate.instant(`accounting.period.parts.${value}`) as string,
    }));
  });

  constructor() {
    effect(() => {
      const [current] = this.yearOptions();
      if (current && !this.year.value) {
        this.year.setValue(current.value);
      }
    });
    effect(() => {
      const year = this.years.value()?.find(({ year }) => String(year) === this.chosenYear());
      const part = this.chosenPart();
      if (year) {
        this.period.set(
          part === 'all' ? { from: year.from, to: year.to } : quarterOf(year, Number(part)),
        );
      } else if (this.years.value()?.length === 0) {
        // Sin la lista de ejercicios, el año natural.
        const year = todayIso().slice(0, 4);
        this.period.set({ from: `${year}-01-01`, to: `${year}-12-31` });
      }
    });
  }
}
