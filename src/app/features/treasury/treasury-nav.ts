import { ChangeDetectionStrategy, Component } from '@angular/core';

import { AreaNav, type AreaSection } from '../../core/shell/area-nav';

/** Las secciones de tesorería. */
@Component({
  selector: 'app-treasury-nav',
  imports: [AreaNav],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<app-area-nav keys="treasury.sections." [sections]="sections" />`,
})
export class TreasuryNav {
  protected readonly sections: AreaSection[] = [
    { key: 'forecast', route: '/tesoreria', exact: true },
    { key: 'dueItems', route: '/tesoreria/vencimientos' },
    { key: 'banks', route: '/tesoreria/bancos' },
    { key: 'batches', route: '/tesoreria/remesas' },
    { key: 'mandates', route: '/tesoreria/mandatos' },
  ];
}
