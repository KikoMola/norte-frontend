import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  computed,
  inject,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { from, switchMap } from 'rxjs';

import {
  type BankAccount,
  BankAccountsService,
  type BankTransaction,
  type ListBankTransactionsStatus,
} from '../../api';
import { Session } from '../../core/auth/session';
import { Actions } from '../../core/http/actions';
import { Detail } from '../../core/http/detail';
import { DetailState } from '../../core/http/detail-state';
import { handles } from '../../core/http/http-context';
import { injectFormatter } from '../../core/i18n/formatter';
import { CursorList } from '../../core/lists/cursor-list';
import { ListToolbar } from '../../core/lists/list-toolbar';
import { Badge } from '../../ui/badge/badge';
import { Button } from '../../ui/button/button';
import { DataTable, DataTableCell, type DataTableColumn } from '../../ui/data-table/data-table';
import { Dialogs } from '../../ui/dialog/dialog';
import { type Figure, Figures } from '../../ui/figures/figures';
import { Icon } from '../../ui/icon/icon';
import { PageHeader } from '../../ui/page-header/page-header';
import { Toasts } from '../../ui/toast/toast';
import { TransactionDialog, type TransactionOutcome } from './transaction-dialog';
import { TRANSACTION_TONES, formatIban } from './treasury-format';

/**
 * Una cuenta: su saldo y los movimientos del extracto. Se importa el fichero Norma 43 del banco y cada movimiento se
 * concilia con lo que cobra o paga.
 */
@Component({
  selector: 'app-bank-account-page',
  imports: [
    Badge,
    Button,
    DataTable,
    DataTableCell,
    DetailState,
    Figures,
    Icon,
    ListToolbar,
    PageHeader,
    RouterLink,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if (detail.value(); as account) {
      <app-page-header
        [heading]="account.name"
        [back]="'treasury.banks.title' | translate"
        backLink="/tesoreria/bancos"
      >
        <p headerMeta class="num text-text-2">{{ iban() }}</p>
        @if (canEdit) {
          <a appButton routerLink="editar">
            <app-icon name="lucidePencil" />{{ 'common.edit' | translate }}
          </a>
          <input
            #file
            type="file"
            class="sr-only"
            tabindex="-1"
            aria-hidden="true"
            accept=".n43,.txt,.q43,.aeb,text/plain"
            (change)="importStatement(account, $event)"
          />
          <button
            appButton
            type="button"
            variant="primary"
            [loading]="actions.busy() === 'import'"
            (click)="file.click()"
          >
            <app-icon name="lucideUpload" />{{ 'treasury.banks.import' | translate }}
          </button>
        }
      </app-page-header>

      <app-figures class="max-w-[720px]" [figures]="figures()" />

      <app-data-table
        [columns]="columns()"
        [rows]="list.rows()"
        [rowId]="rowId"
        [status]="list.status()"
        [traceId]="list.traceId()"
        [caption]="'treasury.transactions.title' | translate"
        [hasPrevious]="list.hasPrevious()"
        [hasNext]="list.hasNext()"
        [summary]="'common.pageCount' | translate: { count: list.rows().length }"
        emptyIcon="lucideLandmark"
        [emptyTitle]="
          (list.filter() === 'pending'
            ? 'treasury.transactions.nothingPending'
            : 'treasury.transactions.emptyTitle'
          ) | translate
        "
        [emptyBody]="'treasury.transactions.emptyBody' | translate"
        (next)="list.next()"
        (previous)="list.previous()"
        (retry)="list.reload()"
      >
        <app-list-toolbar
          tableToolbar
          [list]="list"
          [filters]="filters"
          filterKeys="treasury.transactions.filter."
        />
        <ng-template appCell="concept" let-transaction>
          <button
            type="button"
            class="cursor-pointer rounded-sm text-left font-semibold wrap-anywhere hover:underline"
            (click)="open(transaction)"
          >
            {{ transaction.concept }}
          </button>
        </ng-template>
        <ng-template appCell="state" let-transaction>
          <app-badge [tone]="toneOf(transaction)">{{
            'treasury.transactions.state.' + transaction.status | translate
          }}</app-badge>
        </ng-template>
      </app-data-table>
    } @else {
      <app-detail-state
        [detail]="detail"
        [heading]="'treasury.banks.title' | translate"
        backLink="/tesoreria/bancos"
      />
    }
  `,
})
export class BankAccountPage {
  readonly bankAccountId = input.required<string>();

  private readonly api = inject(BankAccountsService);
  private readonly dialogs = inject(Dialogs);
  private readonly injector = inject(Injector);
  private readonly toasts = inject(Toasts);
  private readonly translate = inject(TranslateService);
  protected readonly format = injectFormatter();
  protected readonly canEdit = inject(Session).can('treasury:edit');
  protected readonly actions = new Actions<'import'>();
  protected readonly filters = ['pending', 'reconciled', 'dismissed', 'all'] as const;
  protected readonly rowId = (transaction: BankTransaction) => transaction.id;
  protected readonly toneOf = (transaction: BankTransaction) =>
    TRANSACTION_TONES[transaction.status];

  protected readonly detail = new Detail<BankAccount>(this.bankAccountId, (id) =>
    this.api.getBankAccount(id, { observe: 'response', context: handles(404) }),
  );
  protected readonly iban = computed(() => formatIban(this.detail.value()?.iban ?? ''));

  protected readonly list = new CursorList<BankTransaction, ListBankTransactionsStatus>(
    'pending',
    ({ status, cursor, limit }) =>
      this.api.listBankTransactions(this.bankAccountId(), { status, cursor, limit }),
    this.bankAccountId,
  );

  protected readonly figures = computed<Figure[]>(() => {
    const account = this.detail.value();
    this.format.language();
    return account
      ? [
          {
            label: this.translate.instant('treasury.banks.balance') as string,
            value: this.format.money(account.balance),
          },
          {
            label: this.translate.instant('treasury.banks.pending') as string,
            value: String(account.pendingTransactions),
          },
        ]
      : [];
  });

  protected readonly columns = computed<DataTableColumn<BankTransaction>[]>(() => [
    {
      id: 'date',
      header: 'treasury.transactions.date',
      value: (transaction) => this.format.date(transaction.operationDate),
      numeric: true,
      secondary: true,
    },
    {
      id: 'concept',
      header: 'treasury.transactions.concept',
      value: (transaction) => transaction.concept,
    },
    {
      id: 'amount',
      header: 'treasury.transactions.amount',
      value: (transaction) => this.format.money(transaction.amount),
      numeric: true,
    },
    {
      id: 'state',
      header: 'treasury.transactions.stateHeading',
      value: (transaction) => transaction.status,
      secondary: true,
    },
  ]);

  protected importStatement(account: BankAccount, event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    // Se vacía para poder volver a elegir el mismo fichero.
    input.value = '';
    if (!file) {
      return;
    }
    this.actions.run(
      'import',
      // Los bancos escriben la Norma 43 en Latin-1: leída como UTF-8 se perderían las eñes de los conceptos.
      from(file.arrayBuffer()).pipe(
        switchMap((bytes) =>
          this.api.importBankStatement(
            account.id,
            { content: new TextDecoder('iso-8859-1').decode(bytes) },
            { 'Idempotency-Key': crypto.randomUUID() },
          ),
        ),
      ),
      ({ imported, skipped }) => {
        this.toasts.success(
          this.translate.instant(
            skipped ? 'treasury.banks.importedSkipping' : 'treasury.banks.imported',
            { imported, skipped },
          ),
        );
        this.refresh();
      },
    );
  }

  protected open(transaction: BankTransaction): void {
    this.dialogs
      .open<BankTransaction, TransactionOutcome>(TransactionDialog, transaction, this.injector)
      .subscribe((outcome) => {
        if (outcome) {
          this.toasts.success(this.translate.instant(`treasury.transactions.${outcome}`));
          this.refresh();
        }
      });
  }

  private refresh(): void {
    this.list.reload();
    this.detail.reload();
  }
}
