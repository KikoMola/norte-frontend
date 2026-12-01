import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { OpportunitiesService } from '../../api';
import { I18n } from '../../core/i18n/i18n';
import { formatMoney } from '../../core/i18n/format';
import { Alert } from '../../ui/alert/alert';
import { Chart, type ChartBar } from '../../ui/chart/chart';
import { type Figure, Figures } from '../../ui/figures/figures';
import { Panel } from '../../ui/panel/panel';

/**
 * Inicio comercial (paso 2.9): el embudo abierto, su ponderado por probabilidad y lo ganado este mes, y el importe
 * abierto de cada etapa. El inicio solo lo pinta con el CRM contratado y permiso para ver oportunidades.
 */
@Component({
  selector: 'app-crm-summary',
  imports: [Alert, Chart, Figures, Panel, RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-6' },
  template: `
    @if (summary.error()) {
      <app-alert tone="err">{{ 'home.crm.loadError' | translate }}</app-alert>
    } @else if (summary.hasValue()) {
      <section [attr.aria-label]="'home.crm.figuresLabel' | translate">
        <app-figures [figures]="figures()" />
      </section>
      <app-panel [heading]="'home.crm.chartTitle' | translate">
        <a panelActions class="text-small" routerLink="/oportunidades">{{
          'home.crm.goToFunnel' | translate
        }}</a>
        @if (hasOpen()) {
          <app-chart
            [bars]="bars()"
            [label]="'home.crm.chartTitle' | translate"
            [format]="axisMoney()"
          />
        } @else {
          <p class="text-text-2">{{ 'home.crm.empty' | translate }}</p>
        }
      </app-panel>
    }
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

  protected readonly bars = computed<ChartBar[]>(() =>
    (this.summary.value()?.stages ?? []).map((stage) => ({
      label: stage.stageName,
      value: Number(stage.amount.amount),
    })),
  );

  protected readonly hasOpen = computed(() => this.bars().some((bar) => bar.value > 0));

  protected readonly axisMoney = computed(() => {
    const format = new Intl.NumberFormat(this.i18n.current(), {
      style: 'currency',
      currency: 'EUR',
      maximumFractionDigits: 0,
    });
    return (value: number) => format.format(value);
  });
}
