import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, map, of } from 'rxjs';

import {
  type ListStockMovementsKind,
  type StockMovement,
  StockService,
  type Warehouse,
  WarehousesService,
} from '../../api';
import { injectFormatter } from '../../core/i18n/formatter';
import { CursorList } from '../../core/lists/cursor-list';
import { Badge } from '../../ui/badge/badge';
import { DataTable, DataTableCell, type DataTableColumn } from '../../ui/data-table/data-table';
import { Field } from '../../ui/field/field';
import { Select, type SelectOption } from '../../ui/select/select';
import { documentRoute, injectQuantity } from './inventory-format';

const KINDS = ['all', 'receipt', 'delivery', 'adjustment', 'transfer'] as const;

/** Entradas y salidas del almacén, del más reciente al más antiguo; con `productId`, solo las de ese producto. */
@Component({
  selector: 'app-movement-table',
  imports: [
    Badge,
    DataTable,
    DataTableCell,
    Field,
    ReactiveFormsModule,
    RouterLink,
    Select,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <app-data-table
      [columns]="columns()"
      [rows]="list.rows()"
      [rowId]="rowId"
      [status]="list.status()"
      [traceId]="list.traceId()"
      [caption]="'inventory.movements.title' | translate"
      [hasPrevious]="list.hasPrevious()"
      [hasNext]="list.hasNext()"
      [summary]="'common.pageCount' | translate: { count: list.rows().length }"
      emptyIcon="lucideBoxes"
      [emptyTitle]="'inventory.movements.emptyTitle' | translate"
      [emptyBody]="'inventory.movements.emptyBody' | translate"
      (next)="list.next()"
      (previous)="list.previous()"
      (retry)="list.reload()"
    >
      <div tableToolbar class="mb-4 grid max-w-[460px] grid-cols-2 gap-3">
        <app-field [label]="'inventory.movements.kind' | translate">
          <app-select [formControl]="kind" [options]="kindOptions()" />
        </app-field>
        <app-field [label]="'inventory.movements.warehouse' | translate">
          <app-select [formControl]="warehouse" [options]="warehouseOptions()" />
        </app-field>
      </div>
      <ng-template appCell="product" let-movement>
        <a class="entity" [routerLink]="['/inventario/productos', movement.product.id]">{{
          movement.product.name
        }}</a>
      </ng-template>
      <ng-template appCell="kind" let-movement>
        <span class="inline-flex flex-wrap items-center gap-2">
          {{ 'inventory.movements.kinds.' + movement.kind | translate }}
          @if (movement.voided) {
            <app-badge>{{ 'inventory.movements.voided' | translate }}</app-badge>
          }
        </span>
      </ng-template>
      <ng-template appCell="document" let-movement>
        @if (routeOf(movement); as route) {
          <a class="num entity whitespace-nowrap" [routerLink]="route">{{
            movement.document?.number
          }}</a>
        } @else {
          {{ movement.document?.number ?? movement.note }}
        }
      </ng-template>
      <ng-template appCell="quantity" let-movement>
        <span class="font-semibold" [class.line-through]="movement.voided">{{
          quantity(movement.quantity, movement.product.unit, true)
        }}</span>
      </ng-template>
    </app-data-table>
  `,
})
export class MovementTable {
  readonly productId = input<string>();

  private readonly api = inject(StockService);
  private readonly warehousesApi = inject(WarehousesService);
  private readonly translate = inject(TranslateService);
  private readonly format = injectFormatter();
  protected readonly quantity = injectQuantity();
  protected readonly rowId = (movement: StockMovement) => movement.id;
  protected readonly routeOf = documentRoute;

  protected readonly kind = new FormControl<ListStockMovementsKind>('all', { nonNullable: true });
  protected readonly warehouse = new FormControl('', { nonNullable: true });
  private readonly chosenKind = toSignal(this.kind.valueChanges, { initialValue: 'all' as const });
  private readonly chosenWarehouse = toSignal(this.warehouse.valueChanges, { initialValue: '' });

  protected readonly list = new CursorList<StockMovement>(
    'all',
    ({ cursor, limit }) =>
      this.api.listStockMovements({
        cursor,
        limit,
        productId: this.productId(),
        kind: this.chosenKind(),
        warehouseId: this.chosenWarehouse() || undefined,
      }),
    computed(() => [this.productId(), this.chosenKind(), this.chosenWarehouse()].join()),
  );

  private readonly warehouses = rxResource({
    stream: () =>
      this.warehousesApi.listWarehouses().pipe(
        map((list) => list.items),
        catchError(() => of([] as Warehouse[])),
      ),
  });
  protected readonly kindOptions = computed<SelectOption<string>[]>(() => {
    this.format.language();
    return KINDS.map((value) => ({
      value,
      label: this.translate.instant(`inventory.movements.kinds.${value}`) as string,
    }));
  });
  protected readonly warehouseOptions = computed<SelectOption<string>[]>(() => {
    this.format.language();
    return [
      { value: '', label: this.translate.instant('inventory.movements.allWarehouses') as string },
      ...(this.warehouses.value() ?? []).map(({ id, name }) => ({ value: id, label: name })),
    ];
  });

  protected readonly columns = computed<DataTableColumn<StockMovement>[]>(() => [
    ...(this.productId()
      ? []
      : [
          {
            id: 'product',
            header: 'inventory.stock.product',
            value: (movement: StockMovement) => movement.product.name,
          },
        ]),
    {
      id: 'date',
      header: 'inventory.movements.date',
      value: (movement) => this.format.date(movement.date),
      numeric: !this.productId(),
      secondary: !this.productId(),
    },
    {
      id: 'kind',
      header: 'inventory.movements.kind',
      value: (movement) => movement.kind,
      secondary: true,
    },
    {
      id: 'warehouse',
      header: 'inventory.movements.warehouse',
      value: (movement) => movement.warehouse.name,
      secondary: true,
    },
    {
      id: 'document',
      header: 'inventory.movements.document',
      value: (movement) => movement.document?.number ?? movement.note ?? '',
      secondary: true,
    },
    {
      id: 'quantity',
      header: 'inventory.movements.quantity',
      value: (movement) => movement.quantity,
      numeric: true,
    },
  ]);
}
