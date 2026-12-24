import { ChangeDetectionStrategy, Component } from '@angular/core';

import { AreaNav, type AreaSection } from '../../core/shell/area-nav';

/** Las secciones de inventario. */
@Component({
  selector: 'app-inventory-nav',
  imports: [AreaNav],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<app-area-nav keys="inventory.sections." [sections]="sections" />`,
})
export class InventoryNav {
  protected readonly sections: AreaSection[] = [
    { key: 'stock', route: '/inventario', exact: true },
    { key: 'movements', route: '/inventario/movimientos' },
    { key: 'warehouses', route: '/inventario/almacenes' },
  ];
}
