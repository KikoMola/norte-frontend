import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { PageHeader } from '../../ui/page-header/page-header';
import { InventoryNav } from './inventory-nav';
import { MovementTable } from './movement-table';

/** Todos los movimientos de almacén. */
@Component({
  selector: 'app-movements-page',
  imports: [InventoryNav, MovementTable, PageHeader, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-page-header [heading]="'inventory.movements.title' | translate" />
    <app-inventory-nav />
    <app-movement-table />
  `,
})
export class MovementsPage {}
