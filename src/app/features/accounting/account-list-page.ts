import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  computed,
  inject,
  signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { type Account, AccountsService } from '../../api';
import { Session } from '../../core/auth/session';
import { toProblem } from '../../core/http/http-context';
import { Badge } from '../../ui/badge/badge';
import { Button } from '../../ui/button/button';
import { DataTable, DataTableCell, type DataTableColumn } from '../../ui/data-table/data-table';
import { Dialogs } from '../../ui/dialog/dialog';
import { Icon } from '../../ui/icon/icon';
import { PageHeader } from '../../ui/page-header/page-header';
import { Search } from '../../ui/search/search';
import { Toasts } from '../../ui/toast/toast';
import { AccountDialog } from './account-dialog';
import { AccountingNav } from './accounting-nav';

/** Plan de cuentas. Llega entero y se filtra aquí, por código o por nombre. */
@Component({
  selector: 'app-account-list-page',
  imports: [
    AccountingNav,
    Badge,
    Button,
    DataTable,
    DataTableCell,
    Icon,
    PageHeader,
    RouterLink,
    Search,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-page-header [heading]="'accounting.accounts.title' | translate">
      @if (canEdit) {
        <button appButton type="button" variant="primary" (click)="create()">
          <app-icon name="lucidePlus" />{{ 'accounting.accounts.new' | translate }}
        </button>
      }
    </app-page-header>
    <app-accounting-nav />

    <app-data-table
      [columns]="columns"
      [rows]="rows()"
      [rowId]="rowId"
      [status]="status()"
      [traceId]="traceId()"
      [caption]="'accounting.accounts.title' | translate"
      [paginated]="false"
      emptyIcon="lucideBookOpen"
      [emptyTitle]="'common.noResultsTitle' | translate: { q: query() }"
      [emptyBody]="'common.noResultsBody' | translate"
      (retry)="accounts.reload()"
    >
      <div tableToolbar class="mb-4 max-w-[360px]">
        <app-search
          [placeholder]="'accounting.accounts.search' | translate"
          [label]="'accounting.accounts.search' | translate"
          [(value)]="query"
        />
      </div>
      <ng-template appCell="code" let-account>
        <a class="num entity" [routerLink]="account.id">{{ account.code }}</a>
      </ng-template>
      <ng-template appCell="name" let-account>
        <span class="flex flex-wrap items-center gap-2">
          {{ account.name }}
          @if (account.archived) {
            <app-badge [dot]="false">{{ 'accounting.accounts.archived' | translate }}</app-badge>
          }
        </span>
      </ng-template>
      <ng-template appCell="nature" let-account>
        {{ 'accounting.natures.' + account.nature | translate }}
      </ng-template>
    </app-data-table>
  `,
})
export class AccountListPage {
  private readonly api = inject(AccountsService);
  private readonly dialogs = inject(Dialogs);
  private readonly injector = inject(Injector);
  private readonly toasts = inject(Toasts);
  private readonly translate = inject(TranslateService);
  protected readonly canEdit = inject(Session).can('accounting:edit');

  protected readonly query = signal('');
  protected readonly accounts = rxResource({ stream: () => this.api.listAccounts() });
  protected readonly rows = computed(() => {
    const q = this.query().trim().toLowerCase();
    return (this.accounts.hasValue() ? this.accounts.value().items : []).filter(
      (account) => account.code.startsWith(q) || account.name.toLowerCase().includes(q),
    );
  });
  protected readonly status = computed(() =>
    this.accounts.isLoading() ? 'loading' : this.accounts.error() ? 'error' : 'ready',
  );
  protected readonly traceId = computed(() => toProblem(this.accounts.error())?.traceId);
  protected readonly rowId = (account: Account) => account.id;

  protected readonly columns: DataTableColumn<Account>[] = [
    { id: 'code', header: 'accounting.accounts.code', value: (account) => account.code },
    { id: 'name', header: 'accounting.accounts.name', value: (account) => account.name },
    {
      id: 'nature',
      header: 'accounting.accounts.nature',
      value: (account) => account.nature,
      secondary: true,
    },
  ];

  protected create(): void {
    this.dialogs
      .open<undefined, Account>(AccountDialog, undefined, this.injector)
      .subscribe((account) => {
        if (account) {
          this.accounts.reload();
          this.toasts.success(
            this.translate.instant('accounting.accounts.saved', { code: account.code }),
          );
        }
      });
  }
}
