import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { type BankAccount, BankAccountsService } from '../../api';
import { Can } from '../../core/auth/can';
import { toProblem } from '../../core/http/http-context';
import { injectFormatter } from '../../core/i18n/formatter';
import { Badge } from '../../ui/badge/badge';
import { Button } from '../../ui/button/button';
import { DataTable, DataTableCell, type DataTableColumn } from '../../ui/data-table/data-table';
import { Icon } from '../../ui/icon/icon';
import { PageHeader } from '../../ui/page-header/page-header';
import { formatIban } from './treasury-format';
import { TreasuryNav } from './treasury-nav';

/** Cuentas bancarias con su saldo y los movimientos que quedan por conciliar. */
@Component({
  selector: 'app-bank-account-list-page',
  imports: [
    Badge,
    Button,
    Can,
    DataTable,
    DataTableCell,
    Icon,
    PageHeader,
    RouterLink,
    TranslatePipe,
    TreasuryNav,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-page-header [heading]="'treasury.banks.title' | translate">
      <a *appCan="'treasury:edit'" appButton variant="primary" routerLink="nueva">
        <app-icon name="lucidePlus" />{{ 'treasury.banks.new' | translate }}
      </a>
    </app-page-header>
    <app-treasury-nav />

    <app-data-table
      [columns]="columns()"
      [rows]="rows()"
      [rowId]="rowId"
      [status]="status()"
      [traceId]="traceId()"
      [caption]="'treasury.banks.title' | translate"
      [paginated]="false"
      emptyIcon="lucideLandmark"
      [emptyTitle]="'treasury.banks.emptyTitle' | translate"
      [emptyBody]="'treasury.banks.emptyBody' | translate"
      (retry)="accounts.reload()"
    >
      <ng-template appCell="name" let-account>
        <span class="flex flex-wrap items-center gap-2">
          <a class="entity" [routerLink]="account.id">{{ account.name }}</a>
          @if (account.archived) {
            <app-badge [dot]="false">{{ 'treasury.banks.archived' | translate }}</app-badge>
          }
        </span>
      </ng-template>
    </app-data-table>
  `,
})
export class BankAccountListPage {
  private readonly api = inject(BankAccountsService);
  private readonly format = injectFormatter();

  protected readonly accounts = rxResource({ stream: () => this.api.listBankAccounts() });
  protected readonly rows = computed(() =>
    this.accounts.hasValue() ? this.accounts.value().items : [],
  );
  protected readonly status = computed(() =>
    this.accounts.isLoading() ? 'loading' : this.accounts.error() ? 'error' : 'ready',
  );
  protected readonly traceId = computed(() => toProblem(this.accounts.error())?.traceId);
  protected readonly rowId = (account: BankAccount) => account.id;

  protected readonly columns = computed<DataTableColumn<BankAccount>[]>(() => [
    { id: 'name', header: 'treasury.banks.name', value: (account) => account.name },
    {
      id: 'iban',
      header: 'treasury.banks.iban',
      value: (account) => formatIban(account.iban),
      secondary: true,
    },
    {
      id: 'pending',
      header: 'treasury.banks.pending',
      value: (account) => String(account.pendingTransactions),
      numeric: true,
      secondary: true,
      labelled: true,
    },
    {
      id: 'balance',
      header: 'treasury.banks.balance',
      value: (account) => this.format.money(account.balance),
      numeric: true,
    },
  ]);
}
