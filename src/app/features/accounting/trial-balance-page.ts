import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { FiscalYearsService, type TrialBalanceRow } from '../../api';
import { toProblem } from '../../core/http/http-context';
import { injectFormatter } from '../../core/i18n/formatter';
import { DataTable, DataTableCell, type DataTableColumn } from '../../ui/data-table/data-table';
import { type Figure, Figures } from '../../ui/figures/figures';
import { PageHeader } from '../../ui/page-header/page-header';
import type { Period } from './accounting-format';
import { AccountingNav } from './accounting-nav';
import { PeriodPicker } from './period-picker';

/** Balance de sumas y saldos, con el resultado del periodo por delante. */
@Component({
  selector: 'app-trial-balance-page',
  imports: [
    AccountingNav,
    DataTable,
    DataTableCell,
    Figures,
    PageHeader,
    PeriodPicker,
    RouterLink,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-page-header [heading]="'accounting.trialBalance.title' | translate" />
    <app-accounting-nav />
    <app-period-picker [(period)]="period" />
    @if (figures().length) {
      <app-figures [figures]="figures()" />
    }
    <app-data-table
      [columns]="columns()"
      [rows]="rows()"
      [rowId]="rowId"
      [status]="status()"
      [traceId]="traceId()"
      [caption]="'accounting.trialBalance.title' | translate"
      [paginated]="false"
      emptyIcon="lucideBookOpen"
      [emptyTitle]="'accounting.trialBalance.emptyTitle' | translate"
      [emptyBody]="'accounting.trialBalance.emptyBody' | translate"
      (retry)="balance.reload()"
    >
      <ng-template appCell="account" let-row>
        <a
          class="no-underline hover:underline"
          [routerLink]="['/contabilidad/cuentas', row.account.id]"
        >
          <span class="num font-semibold">{{ row.account.code }}</span> {{ row.account.name }}
        </a>
      </ng-template>
    </app-data-table>
    @if (sums(); as sums) {
      <p class="num flex flex-wrap justify-end gap-x-8 gap-y-1 font-semibold">
        <span>{{ 'accounting.trialBalance.debitSum' | translate: { amount: sums.debit } }}</span>
        <span>{{ 'accounting.trialBalance.creditSum' | translate: { amount: sums.credit } }}</span>
      </p>
    }
  `,
})
export class TrialBalancePage {
  private readonly api = inject(FiscalYearsService);
  private readonly translate = inject(TranslateService);
  private readonly format = injectFormatter();

  protected readonly period = signal<Period | undefined>(undefined);
  protected readonly balance = rxResource({
    params: () => this.period(),
    stream: ({ params }) => this.api.getTrialBalance(params),
  });
  private readonly value = computed(() =>
    this.balance.hasValue() ? this.balance.value() : undefined,
  );
  protected readonly rows = computed(() => this.value()?.rows ?? []);
  protected readonly status = computed(() =>
    this.balance.error() ? 'error' : this.value() ? 'ready' : 'loading',
  );
  protected readonly traceId = computed(() => toProblem(this.balance.error())?.traceId);
  protected readonly rowId = (row: TrialBalanceRow) => row.account.id;
  protected readonly sums = computed(() => {
    const value = this.value();
    return (
      value?.rows.length && {
        debit: this.format.money(value.debit),
        credit: this.format.money(value.credit),
      }
    );
  });

  protected readonly figures = computed<Figure[]>(() => {
    const value = this.value();
    this.format.language();
    return value
      ? (['income', 'expenses', 'result'] as const).map((key) => ({
          label: this.translate.instant(`accounting.trialBalance.${key}`) as string,
          value: this.format.money(value[key]),
          tone: key === 'result' && Number(value.result.amount) < 0 ? 'err' : 'neutral',
        }))
      : [];
  });

  protected readonly columns = computed<DataTableColumn<TrialBalanceRow>[]>(() => [
    {
      id: 'account',
      header: 'accounting.entry.account',
      value: (row) => `${row.account.code} ${row.account.name}`,
    },
    ...(['opening', 'debit', 'credit'] as const).map((key) => ({
      id: key,
      header: `accounting.ledger.${key}`,
      value: (row: TrialBalanceRow) => (Number(row[key].amount) ? this.format.money(row[key]) : ''),
      numeric: true,
      secondary: true,
      labelled: true,
    })),
    {
      id: 'balance',
      header: 'accounting.ledger.balance',
      value: (row) => this.format.money(row.balance),
      numeric: true,
    },
  ]);
}
