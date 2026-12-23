import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { type GoodsReceiptSummary, GoodsReceiptsService } from '../../api';
import { injectFormatter } from '../../core/i18n/formatter';
import { CursorList } from '../../core/lists/cursor-list';
import { ListToolbar } from '../../core/lists/list-toolbar';
import { Badge } from '../../ui/badge/badge';
import { DataTable, DataTableCell, type DataTableColumn } from '../../ui/data-table/data-table';
import { PageHeader } from '../../ui/page-header/page-header';

/** Recepciones de mercancía. Se crean al recibir un pedido a proveedor, así que aquí no se dan de alta. */
@Component({
  selector: 'app-goods-receipt-list-page',
  imports: [Badge, DataTable, DataTableCell, ListToolbar, PageHeader, RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-page-header [heading]="'purchasing.receipts.title' | translate" />

    <app-data-table
      [columns]="columns()"
      [rows]="list.rows()"
      [rowId]="rowId"
      [status]="list.status()"
      [traceId]="list.traceId()"
      [caption]="'purchasing.receipts.title' | translate"
      [hasPrevious]="list.hasPrevious()"
      [hasNext]="list.hasNext()"
      [summary]="'common.pageCount' | translate: { count: list.rows().length }"
      emptyIcon="lucidePackageCheck"
      [emptyTitle]="
        list.query()
          ? ('common.noResultsTitle' | translate: { q: list.query() })
          : ('purchasing.receipts.emptyTitle' | translate)
      "
      [emptyBody]="
        (list.query() ? 'common.noResultsBody' : 'purchasing.receipts.emptyBody') | translate
      "
      (next)="list.next()"
      (previous)="list.previous()"
      (retry)="list.reload()"
    >
      <app-list-toolbar tableToolbar [list]="list" [search]="'purchasing.search' | translate" />
      <ng-template appCell="number" let-receipt>
        <a class="num entity whitespace-nowrap" [routerLink]="receipt.id">{{ receipt.number }}</a>
      </ng-template>
      <ng-template appCell="state" let-receipt>
        <app-badge [tone]="receipt.status === 'voided' ? 'neutral' : 'ok'">{{
          'purchasing.receipts.state.' + receipt.status | translate
        }}</app-badge>
      </ng-template>
      <ng-template appCell="order" let-receipt>
        <a class="num entity" [routerLink]="['/pedidos-a-proveedor', receipt.purchaseOrder.id]">{{
          receipt.purchaseOrder.number
        }}</a>
      </ng-template>
    </app-data-table>
  `,
})
export class GoodsReceiptListPage {
  private readonly api = inject(GoodsReceiptsService);
  private readonly format = injectFormatter();
  protected readonly rowId = (receipt: GoodsReceiptSummary) => receipt.id;

  protected readonly list = new CursorList<GoodsReceiptSummary>('all', ({ q, cursor, limit }) =>
    this.api.listGoodsReceipts({ q, cursor, limit }),
  );

  protected readonly columns = computed<DataTableColumn<GoodsReceiptSummary>[]>(() => [
    { id: 'number', header: 'purchasing.columns.number', value: (r) => r.number },
    {
      id: 'receivedOn',
      header: 'purchasing.columns.date',
      value: (r) => this.format.date(r.receivedOn),
      numeric: true,
      secondary: true,
    },
    {
      id: 'supplier',
      header: 'purchasing.columns.supplier',
      value: (r) => r.supplier.name,
      secondary: true,
    },
    { id: 'order', header: 'purchasing.columns.order', value: (r) => r.purchaseOrder.number },
    { id: 'state', header: 'purchasing.columns.state', value: (r) => r.status },
  ]);
}
