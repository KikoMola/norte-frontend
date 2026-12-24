import { ChangeDetectionStrategy, Component, computed, effect, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { type FiscalYear, FiscalYearsService } from '../../api';
import { Session } from '../../core/auth/session';
import { injectConfirm } from '../../core/forms/confirm';
import { FormMessages } from '../../core/forms/form-messages';
import { FormSaver } from '../../core/forms/form-saver';
import { Actions } from '../../core/http/actions';
import { handles, toProblem } from '../../core/http/http-context';
import { injectFormatter, todayIso } from '../../core/i18n/formatter';
import { Badge } from '../../ui/badge/badge';
import { Button } from '../../ui/button/button';
import { DataTable, DataTableCell, type DataTableColumn } from '../../ui/data-table/data-table';
import { Field } from '../../ui/field/field';
import { PageHeader } from '../../ui/page-header/page-header';
import { Panel } from '../../ui/panel/panel';
import { Select, type SelectOption } from '../../ui/select/select';
import { Toasts } from '../../ui/toast/toast';
import { canClose, lastMonthEnds } from './accounting-format';
import { AccountingNav } from './accounting-nav';

const MONTHS = 12;

/** Ejercicios: su resultado, el cierre anual y hasta qué mes está cerrada la contabilidad. */
@Component({
  selector: 'app-fiscal-years-page',
  imports: [
    AccountingNav,
    Badge,
    Button,
    DataTable,
    DataTableCell,
    Field,
    FormMessages,
    PageHeader,
    Panel,
    ReactiveFormsModule,
    Select,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-page-header [heading]="'accounting.fiscalYears.title' | translate" />
    <app-accounting-nav />

    <app-data-table
      [columns]="columns()"
      [rows]="rows()"
      [rowId]="rowId"
      [status]="status()"
      [traceId]="traceId()"
      [caption]="'accounting.fiscalYears.title' | translate"
      [paginated]="false"
      (retry)="years.reload()"
    >
      <ng-template appCell="state" let-year>
        <app-badge [tone]="year.closed ? 'neutral' : 'ok'">{{
          'accounting.fiscalYears.state.' + (year.closed ? 'closed' : 'open') | translate
        }}</app-badge>
      </ng-template>
      <ng-template appCell="action" let-year>
        @if (closable(year)) {
          <button
            appButton
            size="sm"
            type="button"
            [loading]="actions.busy() === 'close'"
            (click)="closeYear(year)"
          >
            {{ 'accounting.fiscalYears.close' | translate: { year: year.year } }}
          </button>
        }
      </ng-template>
    </app-data-table>

    @if (years.hasValue()) {
      <app-panel
        split
        class="max-w-[920px]"
        [heading]="'accounting.lock.title' | translate"
        [description]="'accounting.lock.help' | translate"
      >
        @if (canClosePeriods) {
          <form [formGroup]="form" (ngSubmit)="saveLock()" class="flex flex-col gap-4" novalidate>
            <app-form-messages [saver]="saver" />
            <div class="flex flex-wrap items-end gap-3">
              <app-field
                class="w-64 max-w-full"
                [label]="'accounting.lock.until' | translate"
                [error]="saver.errorFor('lockedUntil')"
              >
                <app-select formControlName="lockedUntil" [options]="lockOptions()" />
              </app-field>
              <button appButton type="submit" [loading]="saver.saving()">
                {{ 'accounting.lock.save' | translate }}
              </button>
            </div>
          </form>
        } @else {
          <p>{{ lockedText() }}</p>
        }
      </app-panel>
    }
  `,
})
export class FiscalYearsPage {
  private readonly api = inject(FiscalYearsService);
  private readonly confirm = injectConfirm();
  private readonly toasts = inject(Toasts);
  private readonly translate = inject(TranslateService);
  private readonly format = injectFormatter();
  protected readonly canClosePeriods = inject(Session).can('accounting:close');
  protected readonly actions = new Actions<'close'>();

  protected readonly years = rxResource({ stream: () => this.api.listFiscalYears() });
  protected readonly rows = computed(() => (this.years.hasValue() ? this.years.value().items : []));
  private readonly lockedUntil = computed(() =>
    this.years.hasValue() ? (this.years.value().lockedUntil ?? '') : '',
  );
  protected readonly status = computed(() =>
    this.years.isLoading() ? 'loading' : this.years.error() ? 'error' : 'ready',
  );
  protected readonly traceId = computed(() => toProblem(this.years.error())?.traceId);
  protected readonly rowId = (year: FiscalYear) => String(year.year);
  protected readonly closable = (year: FiscalYear) =>
    this.canClosePeriods && canClose(year, this.rows(), todayIso());

  protected readonly form = inject(NonNullableFormBuilder).group({ lockedUntil: [''] });
  protected readonly saver = new FormSaver(this.form);
  protected readonly lockedText = computed(() => {
    this.format.language();
    const date = this.lockedUntil();
    return date
      ? this.format.date(date)
      : (this.translate.instant('accounting.lock.none') as string);
  });
  protected readonly lockOptions = computed<SelectOption<string>[]>(() => {
    this.format.language();
    const current = this.lockedUntil();
    const ends = lastMonthEnds(todayIso(), MONTHS);
    return [
      { value: '', label: this.translate.instant('accounting.lock.none') as string },
      ...(current && !ends.includes(current) ? [current, ...ends] : ends).map((date) => ({
        value: date,
        label: this.format.date(date),
      })),
    ];
  });

  constructor() {
    effect(() => this.form.reset({ lockedUntil: this.lockedUntil() }));
  }

  protected readonly columns = computed<DataTableColumn<FiscalYear>[]>(() => [
    { id: 'year', header: 'accounting.fiscalYears.year', value: (year) => String(year.year) },
    {
      id: 'period',
      header: 'accounting.fiscalYears.period',
      value: (year) => `${this.format.date(year.from)} – ${this.format.date(year.to)}`,
      secondary: true,
    },
    {
      id: 'entries',
      header: 'accounting.fiscalYears.entries',
      value: (year) => String(year.entryCount),
      numeric: true,
      secondary: true,
      labelled: true,
    },
    {
      id: 'result',
      header: 'accounting.trialBalance.result',
      value: (year) => this.format.money(year.result),
      numeric: true,
    },
    { id: 'state', header: 'accounting.fiscalYears.stateHeading', value: () => '' },
    ...(this.rows().some(this.closable)
      ? [{ id: 'action', header: 'accounting.fiscalYears.action', value: () => '', numeric: true }]
      : []),
  ]);

  protected closeYear({ year }: FiscalYear): void {
    this.confirm('accounting.fiscalYears.close', { year }).subscribe(() =>
      this.actions.run(
        'close',
        this.api.closeFiscalYear(year, { 'Idempotency-Key': crypto.randomUUID() }),
        (list) => {
          this.years.set(list);
          this.toasts.success(this.translate.instant('accounting.fiscalYears.closed', { year }));
        },
      ),
    );
  }

  protected saveLock(): void {
    this.saver.submit(
      () =>
        this.api.setAccountingLock(
          { lockedUntil: this.form.getRawValue().lockedUntil || null },
          { context: handles(409, 422) },
        ),
      (list) => {
        this.years.set(list);
        this.toasts.success(this.translate.instant('accounting.lock.saved'));
      },
    );
  }
}
