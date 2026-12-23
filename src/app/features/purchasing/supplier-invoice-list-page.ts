import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import {
  type ListSupplierInvoicesStatus,
  type SupplierInvoiceSummary,
  SupplierInvoicesService,
} from '../../api';
import { Can } from '../../core/auth/can';
import { injectFormatter } from '../../core/i18n/formatter';
import { CursorList } from '../../core/lists/cursor-list';
import { ListToolbar } from '../../core/lists/list-toolbar';
import { Badge } from '../../ui/badge/badge';
import { Button } from '../../ui/button/button';
import { DataTable, DataTableCell, type DataTableColumn } from '../../ui/data-table/data-table';
import { Icon } from '../../ui/icon/icon';
import { PageHeader } from '../../ui/page-header/page-header';
import { SUPPLIER_INVOICE_TONES, supplierInvoiceState } from './purchasing-format';

/** Facturas de proveedores, con lo que queda por pagar y cuándo vence. */
@Component({
  selector: 'app-supplier-invoice-list-page',
  imports: [
    Badge,
    Button,
    Can,
    DataTable,
    DataTableCell,
    Icon,
    ListToolbar,
    PageHeader,
    RouterLink,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-page-header [heading]="'purchasing.invoices.title' | translate">
      <a *appCan="'supplier-invoice:edit'" appButton variant="primary" routerLink="nueva">
        <app-icon name="lucidePlus" />{{ 'purchasing.invoices.new' | translate }}
      </a>
    </app-page-header>

    <app-data-table
      [columns]="columns()"
      [rows]="list.rows()"
      [rowId]="rowId"
      [status]="list.status()"
      [traceId]="list.traceId()"
      [caption]="'purchasing.invoices.title' | translate"
      [hasPrevious]="list.hasPrevious()"
      [hasNext]="list.hasNext()"
      [summary]="'common.pageCount' | translate: { count: list.rows().length }"
      emptyIcon="lucideFileInput"
      [emptyTitle]="
        list.query()
          ? ('common.noResultsTitle' | translate: { q: list.query() })
          : ('purchasing.invoices.emptyTitle' | translate)
      "
      [emptyBody]="
        (list.query() ? 'common.noResultsBody' : 'purchasing.invoices.emptyBody') | translate
      "
      (next)="list.next()"
      (previous)="list.previous()"
      (retry)="list.reload()"
    >
      <app-list-toolbar
        tableToolbar
        [list]="list"
        [search]="'purchasing.search' | translate"
        [filters]="filters"
        filterKeys="purchasing.invoices.filter."
      />
      <ng-template appCell="number" let-invoice>
        <a class="num entity whitespace-nowrap" [routerLink]="invoice.id">{{ invoice.number }}</a>
      </ng-template>
      <ng-template appCell="state" let-invoice>
        @let state = stateOf(invoice);
        <app-badge [tone]="tones[state]">{{
          'purchasing.invoices.state.' + state | translate
        }}</app-badge>
      </ng-template>
    </app-data-table>
  `,
})
export class SupplierInvoiceListPage {
  private readonly api = inject(SupplierInvoicesService);
  private readonly format = injectFormatter();
  protected readonly tones = SUPPLIER_INVOICE_TONES;
  protected readonly stateOf = supplierInvoiceState;
  protected readonly filters = ['all', 'draft', 'unpaid', 'paid'] as const;
  protected readonly rowId = (invoice: SupplierInvoiceSummary) => invoice.id;

  protected readonly list = new CursorList<SupplierInvoiceSummary, ListSupplierInvoicesStatus>(
    'all',
    (params) => this.api.listSupplierInvoices(params),
  );

  protected readonly columns = computed<DataTableColumn<SupplierInvoiceSummary>[]>(() => [
    { id: 'number', header: 'purchasing.columns.number', value: (i) => i.number },
    {
      id: 'issueDate',
      header: 'purchasing.columns.date',
      value: (i) => this.format.date(i.issueDate),
      numeric: true,
      secondary: true,
    },
    {
      id: 'supplier',
      header: 'purchasing.columns.supplier',
      value: (i) => i.supplier.name,
      secondary: true,
    },
    {
      id: 'supplierNumber',
      header: 'purchasing.columns.supplierNumber',
      value: (i) => i.supplierNumber,
      secondary: true,
      labelled: true,
    },
    {
      id: 'dueDate',
      header: 'purchasing.columns.dueDate',
      value: (i) => this.format.date(i.nextDueDate),
      numeric: true,
      secondary: true,
      labelled: true,
    },
    {
      id: 'total',
      header: 'purchasing.columns.total',
      value: (i) => this.format.money(i.total),
      numeric: true,
    },
    { id: 'state', header: 'purchasing.columns.state', value: (i) => supplierInvoiceState(i) },
  ]);
}
