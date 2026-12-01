import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { map } from 'rxjs';

import { type Opportunity, OpportunitiesService } from '../../api';
import { Can } from '../../core/auth/can';
import { I18n } from '../../core/i18n/i18n';
import { formatDate, formatMoney } from '../../core/i18n/format';
import { Badge, type BadgeTone } from '../../ui/badge/badge';
import { Button } from '../../ui/button/button';
import { Icon } from '../../ui/icon/icon';
import { Panel } from '../../ui/panel/panel';
import { CompanyStore } from './company-store';

const TONES: Record<Opportunity['status'], BadgeTone> = { open: 'info', won: 'ok', lost: 'err' };

/**
 * Pestaña «Oportunidades» de la ficha de empresa (paso 2.6): las de esa empresa, primero las abiertas, con un alta que
 * ya trae la empresa puesta. Sus textos son los de oportunidades, que carga la ruta.
 */
@Component({
  selector: 'app-company-opportunities-tab',
  imports: [Badge, Button, Can, Icon, Panel, RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (store.company.value(); as company) {
      <app-panel class="max-w-[880px]" [heading]="'opportunities.list.title' | translate">
        <a
          *appCan="'opportunity:edit'"
          panelActions
          appButton
          size="sm"
          variant="ghost"
          routerLink="/oportunidades/nueva"
          [queryParams]="{ empresa: company.id }"
        >
          <app-icon name="lucidePlus" />{{ 'opportunities.list.new' | translate }}
        </a>
        @if (opportunities.error()) {
          <div class="flex items-center gap-3" role="alert">
            <span>{{ 'opportunities.list.loadError' | translate }}</span>
            <button appButton size="sm" type="button" (click)="opportunities.reload()">
              {{ 'opportunities.list.retry' | translate }}
            </button>
          </div>
        } @else if (opportunities.hasValue() && items().length === 0) {
          <p class="text-text-2">{{ 'opportunities.list.emptyBody' | translate }}</p>
        } @else {
          <ul class="flex flex-col divide-y divide-border">
            @for (deal of items(); track deal.id) {
              <li class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3">
                <span class="flex min-w-0 flex-col">
                  <a class="font-medium text-text" [routerLink]="['/oportunidades', deal.id]">{{
                    deal.title
                  }}</a>
                  <span class="text-small text-text-2">
                    {{ 'opportunities.board.close' | translate: { date: date(deal) } }} ·
                    {{ deal.ownerName }}
                  </span>
                </span>
                <span class="flex items-center gap-3">
                  @if (deal.status === 'open') {
                    <app-badge [dot]="false">{{ deal.stageName }}</app-badge>
                  } @else {
                    <app-badge [tone]="tones[deal.status]">{{
                      'opportunities.status.' + deal.status | translate
                    }}</app-badge>
                  }
                  <span class="font-medium tabular-nums">{{ amount(deal) }}</span>
                </span>
              </li>
            }
          </ul>
        }
      </app-panel>
    }
  `,
})
export class CompanyOpportunitiesTab {
  protected readonly store = inject(CompanyStore);
  private readonly api = inject(OpportunitiesService);
  private readonly i18n = inject(I18n);
  protected readonly tones = TONES;

  protected readonly opportunities = rxResource({
    params: () => this.store.companyId() ?? undefined,
    stream: ({ params }) =>
      this.api
        .listOpportunities({ companyId: params, status: 'all', limit: 100 })
        .pipe(map((page) => page.items)),
  });

  /** Primero las abiertas, cada grupo por cierre previsto. */
  protected readonly items = computed(() =>
    [...(this.opportunities.value() ?? [])].sort(
      (a, b) => Number(a.status !== 'open') - Number(b.status !== 'open'),
    ),
  );

  protected amount(deal: Opportunity): string {
    return formatMoney(deal.amount, this.i18n.current());
  }

  protected date(deal: Opportunity): string {
    return formatDate(deal.expectedCloseDate, this.i18n.current());
  }
}
