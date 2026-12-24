import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { map, tap } from 'rxjs';

import { type ListStockStatus, type StockItem, StockService } from '../../api';
import { Can } from '../../core/auth/can';
import { CursorList } from '../../core/lists/cursor-list';
import { ListToolbar } from '../../core/lists/list-toolbar';
import { Button } from '../../ui/button/button';
import { DataTable, DataTableCell, type DataTableColumn } from '../../ui/data-table/data-table';
import { PageHeader } from '../../ui/page-header/page-header';
import { injectQuantity } from './inventory-format';
import { InventoryNav } from './inventory-nav';

const LIMIT = 100;

/** Existencias: lo que hay, lo comprometido con clientes, lo que viene de proveedores y lo que queda libre. */
@Component({
  selector: 'app-stock-page',
  imports: [
    Button,
    Can,
    DataTable,
    DataTableCell,
    InventoryNav,
    ListToolbar,
    PageHeader,
    RouterLink,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-page-header [heading]="'inventory.stock.title' | translate">
      <a *appCan="'inventory:edit'" appButton routerLink="traspaso">{{
        'inventory.transfer.title' | translate
      }}</a>
      <a *appCan="'inventory:edit'" appButton variant="primary" routerLink="recuento">{{
        'inventory.adjustment.title' | translate
      }}</a>
    </app-page-header>
    <app-inventory-nav />

    <app-data-table
      [columns]="columns()"
      [rows]="list.rows()"
      [rowId]="rowId"
      [status]="list.status()"
      [traceId]="list.traceId()"
      [caption]="'inventory.stock.title' | translate"
      [paginated]="false"
      emptyIcon="lucideBoxes"
      [emptyTitle]="
        list.query()
          ? ('common.noResultsTitle' | translate: { q: list.query() })
          : ('inventory.stock.empty.' + list.filter() + 'Title' | translate)
      "
      [emptyBody]="
        (list.query() ? 'common.noResultsBody' : 'inventory.stock.empty.' + list.filter() + 'Body')
          | translate
      "
      (retry)="list.reload()"
    >
      <app-list-toolbar
        tableToolbar
        [list]="list"
        [search]="'inventory.stock.search' | translate"
        [filters]="filters"
        filterKeys="inventory.stock.filter."
      />
      <ng-template appCell="product" let-item>
        <a class="entity" [routerLink]="['productos', item.product.id]">{{ item.product.name }}</a>
      </ng-template>
      <ng-template appCell="available" let-item>
        <span class="font-semibold" [class.text-err]="+item.available < 0">{{
          quantity(item.available, item.product.unit)
        }}</span>
        @if (+item.available < 0) {
          <span class="block text-small text-err">{{ 'inventory.stock.short' | translate }}</span>
        }
      </ng-template>
    </app-data-table>
    @if (hasMore()) {
      <p class="text-text-2">{{ 'inventory.stock.more' | translate: { limit } }}</p>
    }
  `,
})
export class StockPage {
  private readonly api = inject(StockService);
  protected readonly quantity = injectQuantity();
  protected readonly limit = LIMIT;
  protected readonly filters = ['all', 'short'] as const;
  protected readonly rowId = (item: StockItem) => item.product.id;
  protected readonly hasMore = signal(false);

  /** Las existencias no se paginan: salen las primeras y, si hay más, se buscan. */
  protected readonly list = new CursorList<StockItem, ListStockStatus>('all', ({ q, status }) =>
    this.api.listStock({ q, status, limit: LIMIT }).pipe(
      tap((stock) => this.hasMore.set(stock.hasMore)),
      map(({ items }) => ({ items, pageInfo: { hasNext: false } })),
    ),
  );

  protected readonly columns = computed<DataTableColumn<StockItem>[]>(() => {
    const amount = (key: 'onHand' | 'reserved' | 'incoming') => ({
      id: key,
      header: `inventory.stock.${key}`,
      value: (item: StockItem) => this.quantity(item[key], item.product.unit),
      numeric: true,
      secondary: true,
      labelled: true,
    });
    return [
      { id: 'product', header: 'inventory.stock.product', value: (item) => item.product.name },
      {
        id: 'reference',
        header: 'inventory.stock.reference',
        value: (item) => item.product.reference,
        secondary: true,
      },
      amount('onHand'),
      amount('reserved'),
      amount('incoming'),
      {
        id: 'available',
        header: 'inventory.stock.available',
        value: (item) => item.available,
        numeric: true,
      },
    ];
  });
}
