import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { OpportunitiesService } from '../../api';
import { I18n } from '../../core/i18n/i18n';
import { formatMoney } from '../../core/i18n/format';
import { Alert } from '../../ui/alert/alert';
import { BarList, type BarListItem } from '../../ui/bar-list/bar-list';
import { type Figure, Figures } from '../../ui/figures/figures';
import { Panel } from '../../ui/panel/panel';

/**
 * Inicio comercial (paso 2.9): el embudo abierto, su ponderado por probabilidad y lo ganado este mes, y el importe
 * abierto de cada etapa, en su orden. El inicio solo lo pinta con el CRM contratado y permiso para ver oportunidades.
 */
@Component({
  selector: 'app-crm-summary',
  imports: [Alert, BarList, Figures, Panel, RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <app-panel [heading]="'home.crm.title' | translate">
      <a panelActions class="text-small font-medium" routerLink="/oportunidades">{{
        'home.crm.goToFunnel' | translate
      }}</a>
      @if (summary.error()) {
        <app-alert tone="err">{{ 'home.crm.loadError' | translate }}</app-alert>
      } @else if (summary.hasValue()) {
        <div class="flex flex-col gap-7 pt-2">
          <section [attr.aria-label]="'home.crm.figuresLabel' | translate">
            <app-figures [figures]="figures()" />
          </section>
          @if (hasOpen()) {
            <div class="flex flex-col gap-1">
              <h3 class="text-small font-medium text-text-2">
                {{ 'home.crm.chartTitle' | translate }}
              </h3>
              <app-bar-list [items]="stages()" />
            </div>
          } @else {
            <p class="max-w-[60ch] text-text-2">{{ 'home.crm.empty' | translate }}</p>
          }
        </div>
      }
    </app-panel>
  `,
})
export class CrmSummary {
  private readonly api = inject(OpportunitiesService);
  private readonly translate = inject(TranslateService);
  private readonly i18n = inject(I18n);
  private readonly language = toSignal(this.translate.stream('home.crm.open'));

  protected readonly summary = rxResource({ stream: () => this.api.getOpportunitySummary() });

  protected readonly figures = computed<Figure[]>(() => {
    this.language();
    const summary = this.summary.value();
    if (!summary) {
      return [];
    }
    const language = this.i18n.current();
    return [
      {
        label: this.translate.instant('home.crm.open'),
        value: formatMoney(summary.open.amount, language),
        detail: this.translate.instant('home.crm.openCount', { count: summary.open.count }),
      },
      {
        label: this.translate.instant('home.crm.weighted'),
        value: formatMoney(summary.open.weightedAmount, language),
      },
      {
        label: this.translate.instant('home.crm.won'),
        value: formatMoney(summary.wonThisMonth.amount, language),
        detail: this.translate.instant('home.crm.wonCount', { count: summary.wonThisMonth.count }),
      },
    ];
  });

  protected readonly stages = computed<BarListItem[]>(() => {
    const language = this.i18n.current();
    return (this.summary.value()?.stages ?? []).map((stage) => ({
      id: stage.stageId,
      label: stage.stageName,
      detail: String(stage.count),
      value: Number(stage.amount.amount),
      text: formatMoney(stage.amount, language),
    }));
  });

  protected readonly hasOpen = computed(() => this.stages().some((stage) => stage.value > 0));
}
