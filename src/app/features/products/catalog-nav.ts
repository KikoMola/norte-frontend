import { ChangeDetectionStrategy, Component } from '@angular/core';

import { AreaNav, type AreaSection } from '../../core/shell/area-nav';

/** Las secciones del catálogo: productos, tarifas y familias. */
@Component({
  selector: 'app-catalog-nav',
  imports: [AreaNav],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<app-area-nav keys="products.sections." [sections]="sections" />`,
})
export class CatalogNav {
  protected readonly sections: AreaSection[] = [
    { key: 'products', route: '/productos', exact: true },
    { key: 'priceLists', route: '/productos/tarifas' },
    { key: 'families', route: '/productos/familias' },
  ];
}
