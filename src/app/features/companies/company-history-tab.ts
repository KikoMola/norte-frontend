import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { Panel } from '../../ui/panel/panel';
import { CompanyHistory } from './company-history';
import { CompanyStore } from './company-store';

/** Historial completo de la empresa (pasos 1.4 y 1.10), paginado con «Ver más». */
@Component({
  selector: 'app-company-history-tab',
  imports: [CompanyHistory, Panel, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (store.company.value(); as company) {
      <app-panel class="max-w-[880px]" [heading]="'companies.detail.history.title' | translate">
        <app-company-history [companyId]="company.id" [version]="company.updatedAt" />
      </app-panel>
    }
  `,
})
export class CompanyHistoryTab {
  protected readonly store = inject(CompanyStore);
}
