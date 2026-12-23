import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import {
  type ListSalesOrdersStatus,
  type SalesOrderStatus,
  type SalesOrderSummary,
  SalesOrdersService,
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
import { ORDER_TONES } from './sales-format';

/** Pedidos de venta: qué queda por entregar y por facturar de cada uno. */
@Component({
  selector: 'app-sales-order-list-page',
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
    <app-page-header [heading]="'sales.orders.title' | translate">
      <a *appCan="'sales-order:edit'" appButton variant="primary" routerLink="nuevo">
        <app-icon name="lucidePlus" />{{ 'sales.orders.new' | translate }}
      </a>
    </app-page-header>

    <app-data-table
      [columns]="columns()"
      [rows]="list.rows()"
      [rowId]="rowId"
      [status]="list.status()"
      [traceId]="list.traceId()"
      [caption]="'sales.orders.title' | translate"
      [hasPrevious]="list.hasPrevious()"
      [hasNext]="list.hasNext()"
      [summary]="'common.pageCount' | translate: { count: list.rows().length }"
      emptyIcon="lucideClipboardList"
      [emptyTitle]="
        list.query()
          ? ('common.noResultsTitle' | translate: { q: list.query() })
          : ('sales.orders.emptyTitle' | translate)
      "
      [emptyBody]="(list.query() ? 'common.noResultsBody' : 'sales.orders.emptyBody') | translate"
      (next)="list.next()"
      (previous)="list.previous()"
      (retry)="list.reload()"
    >
      <app-list-toolbar
        tableToolbar
        [list]="list"
        [search]="'sales.search' | translate"
        [filters]="filters"
        filterKeys="sales.orders.filter."
      />
      <ng-template appCell="number" let-order>
        <a class="num entity whitespace-nowrap" [routerLink]="order.id">{{ order.number }}</a>
      </ng-template>
      <ng-template appCell="state" let-order>
        <app-badge [tone]="toneOf(order.status)">{{
          'sales.orders.state.' + order.status | translate
        }}</app-badge>
      </ng-template>
      <ng-template appCell="delivery" let-order>{{
        'documents.fulfilment.' + order.deliveryStatus | translate
      }}</ng-template>
      <ng-template appCell="invoicing" let-order>{{
        'documents.fulfilment.' + order.invoicingStatus | translate
      }}</ng-template>
    </app-data-table>
  `,
})
export class SalesOrderListPage {
  private readonly api = inject(SalesOrdersService);
  private readonly format = injectFormatter();
  protected readonly toneOf = (status: SalesOrderStatus) => ORDER_TONES[status];
  protected readonly filters = ['open', 'to_deliver', 'to_invoice', 'all'] as const;
  protected readonly rowId = (order: SalesOrderSummary) => order.id;

  protected readonly list = new CursorList<SalesOrderSummary, ListSalesOrdersStatus>(
    'open',
    (params) => this.api.listSalesOrders(params),
  );

  protected readonly columns = computed<DataTableColumn<SalesOrderSummary>[]>(() => [
    { id: 'number', header: 'sales.columns.number', value: (o) => o.number },
    {
      id: 'orderDate',
      header: 'sales.columns.date',
      value: (o) => this.format.date(o.orderDate),
      numeric: true,
      secondary: true,
    },
    {
      id: 'customer',
      header: 'sales.columns.customer',
      value: (o) => o.customer.name,
      secondary: true,
    },
    {
      id: 'delivery',
      header: 'sales.columns.delivery',
      value: (o) => o.deliveryStatus,
      secondary: true,
      labelled: true,
    },
    {
      id: 'invoicing',
      header: 'sales.columns.invoicing',
      value: (o) => o.invoicingStatus,
      secondary: true,
      labelled: true,
    },
    {
      id: 'total',
      header: 'sales.columns.total',
      value: (o) => this.format.money(o.total),
      numeric: true,
    },
    { id: 'state', header: 'sales.columns.state', value: (o) => o.status },
  ]);
}
