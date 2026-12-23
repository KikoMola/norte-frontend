import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import {
  type ListPurchaseOrdersStatus,
  type PurchaseOrderStatus,
  type PurchaseOrderSummary,
  PurchaseOrdersService,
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
import { ORDER_TONES } from './purchasing-format';

/** Pedidos a proveedor: qué está en camino y qué queda por recibir. */
@Component({
  selector: 'app-purchase-order-list-page',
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
    <app-page-header [heading]="'purchasing.orders.title' | translate">
      <a *appCan="'purchase-order:edit'" appButton variant="primary" routerLink="nuevo">
        <app-icon name="lucidePlus" />{{ 'purchasing.orders.new' | translate }}
      </a>
    </app-page-header>

    <app-data-table
      [columns]="columns()"
      [rows]="list.rows()"
      [rowId]="rowId"
      [status]="list.status()"
      [traceId]="list.traceId()"
      [caption]="'purchasing.orders.title' | translate"
      [hasPrevious]="list.hasPrevious()"
      [hasNext]="list.hasNext()"
      [summary]="'common.pageCount' | translate: { count: list.rows().length }"
      emptyIcon="lucideShoppingCart"
      [emptyTitle]="
        list.query()
          ? ('common.noResultsTitle' | translate: { q: list.query() })
          : ('purchasing.orders.emptyTitle' | translate)
      "
      [emptyBody]="
        (list.query() ? 'common.noResultsBody' : 'purchasing.orders.emptyBody') | translate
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
        filterKeys="purchasing.orders.filter."
      />
      <ng-template appCell="number" let-order>
        <a class="num entity whitespace-nowrap" [routerLink]="order.id">{{ order.number }}</a>
      </ng-template>
      <ng-template appCell="state" let-order>
        <app-badge [tone]="toneOf(order.status)">{{
          'purchasing.orders.state.' + order.status | translate
        }}</app-badge>
      </ng-template>
      <ng-template appCell="receipt" let-order>{{
        'documents.fulfilment.' + order.receiptStatus | translate
      }}</ng-template>
    </app-data-table>
  `,
})
export class PurchaseOrderListPage {
  private readonly api = inject(PurchaseOrdersService);
  private readonly format = injectFormatter();
  protected readonly toneOf = (status: PurchaseOrderStatus) => ORDER_TONES[status];
  protected readonly filters = ['open', 'to_receive', 'completed', 'all'] as const;
  protected readonly rowId = (order: PurchaseOrderSummary) => order.id;

  protected readonly list = new CursorList<PurchaseOrderSummary, ListPurchaseOrdersStatus>(
    'open',
    (params) => this.api.listPurchaseOrders(params),
  );

  protected readonly columns = computed<DataTableColumn<PurchaseOrderSummary>[]>(() => [
    { id: 'number', header: 'purchasing.columns.number', value: (o) => o.number },
    {
      id: 'orderDate',
      header: 'purchasing.columns.date',
      value: (o) => this.format.date(o.orderDate),
      numeric: true,
      secondary: true,
    },
    {
      id: 'supplier',
      header: 'purchasing.columns.supplier',
      value: (o) => o.supplier.name,
      secondary: true,
    },
    {
      id: 'receipt',
      header: 'purchasing.columns.receipt',
      value: (o) => o.receiptStatus,
      secondary: true,
      labelled: true,
    },
    {
      id: 'expectedDate',
      header: 'purchasing.columns.expectedDate',
      value: (o) => this.format.date(o.expectedDate),
      numeric: true,
      secondary: true,
      labelled: true,
    },
    {
      id: 'total',
      header: 'purchasing.columns.total',
      value: (o) => this.format.money(o.total),
      numeric: true,
    },
    { id: 'state', header: 'purchasing.columns.state', value: (o) => o.status },
  ]);
}
