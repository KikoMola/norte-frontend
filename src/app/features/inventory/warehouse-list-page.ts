import { ChangeDetectionStrategy, Component, Injector, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { map } from 'rxjs';

import { type Warehouse, WarehousesService } from '../../api';
import { Session } from '../../core/auth/session';
import { Actions } from '../../core/http/actions';
import { type Loaded, toLoaded } from '../../core/http/detail';
import { toProblem } from '../../core/http/http-context';
import { Badge } from '../../ui/badge/badge';
import { Button } from '../../ui/button/button';
import { DataTable, DataTableCell, type DataTableColumn } from '../../ui/data-table/data-table';
import { Dialogs } from '../../ui/dialog/dialog';
import { Icon } from '../../ui/icon/icon';
import { PageHeader } from '../../ui/page-header/page-header';
import { Toasts } from '../../ui/toast/toast';
import { InventoryNav } from './inventory-nav';
import { WarehouseDialog } from './warehouse-dialog';

/** Los almacenes; el principal es al que llega lo que se recibe y del que sale lo que se entrega. */
@Component({
  selector: 'app-warehouse-list-page',
  imports: [Badge, Button, DataTable, DataTableCell, Icon, InventoryNav, PageHeader, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-page-header [heading]="'inventory.warehouses.title' | translate">
      @if (canEdit) {
        <button appButton type="button" variant="primary" (click)="open()">
          <app-icon name="lucidePlus" />{{ 'inventory.warehouses.new' | translate }}
        </button>
      }
    </app-page-header>
    <app-inventory-nav />

    <app-data-table
      [columns]="columns"
      [rows]="rows()"
      [rowId]="rowId"
      [status]="status()"
      [traceId]="traceId()"
      [caption]="'inventory.warehouses.title' | translate"
      [paginated]="false"
      emptyIcon="lucideBoxes"
      (retry)="warehouses.reload()"
    >
      <ng-template appCell="name" let-warehouse>
        <span class="flex flex-wrap items-center gap-2">
          <span class="font-semibold">{{ warehouse.name }}</span>
          @if (warehouse.isDefault) {
            <app-badge tone="info" [dot]="false">{{
              'inventory.warehouses.default' | translate
            }}</app-badge>
          }
          @if (warehouse.archived) {
            <app-badge [dot]="false">{{ 'inventory.warehouses.archived' | translate }}</app-badge>
          }
        </span>
      </ng-template>
      <ng-template appCell="action" let-warehouse>
        <button
          appButton
          size="sm"
          type="button"
          [attr.aria-label]="'inventory.warehouses.editOf' | translate: { name: warehouse.name }"
          (click)="edit(warehouse)"
        >
          {{ 'common.edit' | translate }}
        </button>
      </ng-template>
    </app-data-table>
  `,
})
export class WarehouseListPage {
  private readonly api = inject(WarehousesService);
  private readonly dialogs = inject(Dialogs);
  private readonly injector = inject(Injector);
  private readonly toasts = inject(Toasts);
  private readonly translate = inject(TranslateService);
  private readonly actions = new Actions<'load'>();
  protected readonly canEdit = inject(Session).can('inventory:edit');

  protected readonly warehouses = rxResource({ stream: () => this.api.listWarehouses() });
  protected readonly rows = computed(() =>
    this.warehouses.hasValue() ? this.warehouses.value().items : [],
  );
  protected readonly status = computed(() =>
    this.warehouses.isLoading() ? 'loading' : this.warehouses.error() ? 'error' : 'ready',
  );
  protected readonly traceId = computed(() => toProblem(this.warehouses.error())?.traceId);
  protected readonly rowId = (warehouse: Warehouse) => warehouse.id;

  protected readonly columns: DataTableColumn<Warehouse>[] = [
    { id: 'name', header: 'inventory.warehouses.name', value: (warehouse) => warehouse.name },
    {
      id: 'address',
      header: 'inventory.warehouses.address',
      value: (warehouse) => warehouse.address ?? '',
      secondary: true,
    },
    ...(this.canEdit
      ? [{ id: 'action', header: 'inventory.warehouses.action', value: () => '', numeric: true }]
      : []),
  ];

  /** La lista no trae la versión de cada almacén, que hace falta para guardar. */
  protected edit(warehouse: Warehouse): void {
    this.actions.run(
      'load',
      this.api.getWarehouse(warehouse.id, { observe: 'response' }).pipe(map(toLoaded)),
      (loaded) => this.open(loaded),
    );
  }

  protected open(warehouse?: Loaded<Warehouse>): void {
    this.dialogs
      .open<Loaded<Warehouse> | undefined, Warehouse>(WarehouseDialog, warehouse, this.injector)
      .subscribe((saved) => {
        if (saved) {
          this.warehouses.reload();
          this.toasts.success(
            this.translate.instant('inventory.warehouses.saved', { name: saved.name }),
          );
        }
      });
  }
}
