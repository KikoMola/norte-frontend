import { ChangeDetectionStrategy, Component } from '@angular/core';

import { AreaNav, type AreaSection } from '../../core/shell/area-nav';

/** Las secciones de contabilidad. */
@Component({
  selector: 'app-accounting-nav',
  imports: [AreaNav],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<app-area-nav keys="accounting.sections." [sections]="sections" />`,
})
export class AccountingNav {
  protected readonly sections: AreaSection[] = [
    { key: 'journal', route: '/contabilidad', exact: true },
    { key: 'accounts', route: '/contabilidad/cuentas' },
    { key: 'trialBalance', route: '/contabilidad/sumas-y-saldos' },
    { key: 'fiscalYears', route: '/contabilidad/ejercicios' },
  ];
}
