import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { type Account, type AccountLedgerRow, AccountsService } from '../../api';
import { Session } from '../../core/auth/session';
import { Detail, type Loaded } from '../../core/http/detail';
import { DetailState } from '../../core/http/detail-state';
import { handles, toProblem } from '../../core/http/http-context';
import { injectFormatter } from '../../core/i18n/formatter';
import { Badge } from '../../ui/badge/badge';
import { Button } from '../../ui/button/button';
import { DataTable, DataTableCell, type DataTableColumn } from '../../ui/data-table/data-table';
import { Dialogs } from '../../ui/dialog/dialog';
import { type Figure, Figures } from '../../ui/figures/figures';
import { Icon } from '../../ui/icon/icon';
import { PageHeader } from '../../ui/page-header/page-header';
import { Toasts } from '../../ui/toast/toast';
import { AccountDialog } from './account-dialog';
import type { Period } from './accounting-format';
import { PeriodPicker } from './period-picker';

/** Libro mayor de una cuenta: sus apuntes en el periodo y el saldo que va quedando. */
@Component({
  selector: 'app-ledger-page',
  imports: [
    Badge,
    Button,
    DataTable,
    DataTableCell,
    DetailState,
    Figures,
    Icon,
    PageHeader,
    PeriodPicker,
    RouterLink,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if (detail.loaded(); as account) {
      <app-page-header
        [heading]="account.value.code + ' ' + account.value.name"
        [back]="'accounting.accounts.title' | translate"
        backLink="/contabilidad/cuentas"
      >
        @if (account.value.archived) {
          <app-badge headerBadge>{{ 'accounting.accounts.archived' | translate }}</app-badge>
        }
        @if (canEdit) {
          <button appButton type="button" (click)="edit(account)">
            <app-icon name="lucidePencil" />{{ 'common.edit' | translate }}
          </button>
        }
      </app-page-header>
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
        [caption]="'accounting.ledger.title' | translate"
        [paginated]="false"
        emptyIcon="lucideBookOpen"
        [emptyTitle]="'accounting.ledger.emptyTitle' | translate"
        [emptyBody]="'accounting.ledger.emptyBody' | translate"
        (retry)="ledger.reload()"
      >
        <ng-template appCell="entry" let-row>
          <a
            class="num entity whitespace-nowrap"
            [routerLink]="['/contabilidad/asientos', row.entry.id]"
            >{{ row.entry.number }}</a
          >
        </ng-template>
      </app-data-table>
    } @else {
      <app-detail-state
        [detail]="detail"
        [heading]="'accounting.accounts.title' | translate"
        backLink="/contabilidad/cuentas"
      />
    }
  `,
})
export class LedgerPage {
  readonly accountId = input.required<string>();

  private readonly api = inject(AccountsService);
  private readonly dialogs = inject(Dialogs);
  private readonly injector = inject(Injector);
  private readonly toasts = inject(Toasts);
  private readonly translate = inject(TranslateService);
  private readonly format = injectFormatter();
  protected readonly canEdit = inject(Session).can('accounting:edit');

  protected readonly detail = new Detail<Account>(this.accountId, (id) =>
    this.api.getAccount(id, { observe: 'response', context: handles(404) }),
  );

  protected readonly period = signal<Period | undefined>(undefined);
  protected readonly ledger = rxResource({
    // Hasta que el selector sepa el ejercicio no hay nada que pedir.
    params: () => {
      const period = this.period();
      return period && { id: this.accountId(), period };
    },
    stream: ({ params }) => this.api.getAccountLedger(params.id, params.period),
  });
  protected readonly rows = computed(() =>
    this.ledger.hasValue() ? this.ledger.value().rows : [],
  );
  protected readonly status = computed(() =>
    this.ledger.error() ? 'error' : this.ledger.hasValue() ? 'ready' : 'loading',
  );
  protected readonly traceId = computed(() => toProblem(this.ledger.error())?.traceId);
  /** Una cuenta puede salir dos veces en el mismo asiento. */
  protected readonly rowId = (row: AccountLedgerRow) =>
    `${row.entry.id}-${row.debit.amount}-${row.credit.amount}-${row.balance.amount}`;

  protected readonly figures = computed<Figure[]>(() => {
    const ledger = this.ledger.hasValue() ? this.ledger.value() : null;
    this.format.language();
    return ledger
      ? (['opening', 'debit', 'credit', 'balance'] as const).map((key) => ({
          label: this.translate.instant(`accounting.ledger.${key}`) as string,
          value: this.format.money(ledger[key]),
        }))
      : [];
  });

  protected readonly columns = computed<DataTableColumn<AccountLedgerRow>[]>(() => {
    const side = (key: 'debit' | 'credit'): DataTableColumn<AccountLedgerRow> => ({
      id: key,
      header: `accounting.ledger.${key}`,
      value: (row) => (Number(row[key].amount) ? this.format.money(row[key]) : ''),
      numeric: true,
      secondary: true,
      labelled: true,
    });
    return [
      { id: 'entry', header: 'accounting.ledger.entry', value: (row) => row.entry.number },
      {
        id: 'date',
        header: 'accounting.journal.date',
        value: (row) => this.format.date(row.date),
        numeric: true,
        secondary: true,
      },
      {
        id: 'description',
        header: 'accounting.journal.description',
        value: (row) => row.description,
        secondary: true,
      },
      side('debit'),
      side('credit'),
      {
        id: 'balance',
        header: 'accounting.ledger.balance',
        value: (row) => this.format.money(row.balance),
        numeric: true,
      },
    ];
  });

  protected edit(account: Loaded<Account>): void {
    this.dialogs
      .open<Loaded<Account>, Account>(AccountDialog, account, this.injector)
      .subscribe((saved) => {
        if (saved) {
          this.detail.reload();
          this.toasts.success(
            this.translate.instant('accounting.accounts.saved', { code: saved.code }),
          );
        }
      });
  }
}
