import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';

import { InvoicesService } from '../../api';
import { Session } from '../../core/auth/session';
import { I18n } from '../../core/i18n/i18n';
import { formatMoney } from '../../core/i18n/format';
import { Alert } from '../../ui/alert/alert';
import { Button } from '../../ui/button/button';
import { Chart, type ChartBar } from '../../ui/chart/chart';
import { type Figure, Figures } from '../../ui/figures/figures';
import { Icon } from '../../ui/icon/icon';
import { PageHeader } from '../../ui/page-header/page-header';
import { Panel } from '../../ui/panel/panel';
import { CrmSummary } from './crm-summary';
import { TodayTasks } from './today-tasks';

/**
 * Inicio (pasos 1.21, 2.7 y 2.9): a la izquierda, cómo va el negocio (lo facturado y lo que falta por cobrar, con los
 * últimos seis meses, y el embudo por etapas); a la derecha, lo que toca hacer hoy, que en el móvil va primero. Cada
 * bloque depende del módulo contratado y del permiso; sin ninguno, la bienvenida con el acceso a empresas.
 */
@Component({
  selector: 'app-home-page',
  imports: [
    Alert,
    Button,
    Chart,
    CrmSummary,
    Figures,
    Icon,
    PageHeader,
    Panel,
    RouterLink,
    TodayTasks,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-page-header
      [heading]="'home.welcome' | translate: { name: firstName() }"
      [description]="today()"
    >
      @if (invoicing() && session.can('invoice:edit')) {
        <a appButton variant="primary" routerLink="/facturas/nueva">
          <app-icon name="lucidePlus" />{{ 'home.newInvoice' | translate }}
        </a>
      }
    </app-page-header>

    @if (crm() || invoicing()) {
      <div
        class="grid items-start gap-x-14 gap-y-10"
        [class.min-[1160px]:grid-cols-[minmax(0,1fr)_340px]]="tasks()"
      >
        <div class="flex min-w-0 flex-col gap-10">
          @if (invoicing()) {
            <app-panel [heading]="'home.billing' | translate">
              <a panelActions class="text-small font-medium" routerLink="/facturas">{{
                'home.goToInvoices' | translate
              }}</a>
              @if (summary.error()) {
                <app-alert tone="err">{{ 'home.loadError' | translate }}</app-alert>
              } @else if (figures().length) {
                <div class="flex flex-col gap-7 pt-2">
                  <section [attr.aria-label]="'home.figuresLabel' | translate">
                    <app-figures [figures]="figures()" />
                  </section>
                  @if (hasInvoiced()) {
                    <div class="flex flex-col gap-3">
                      <h3 class="text-small font-medium text-text-2">
                        {{ 'home.chartTitle' | translate }}
                      </h3>
                      <app-chart
                        markLast
                        [bars]="bars()"
                        [label]="'home.chartTitle' | translate"
                        [format]="axisMoney()"
                      />
                    </div>
                  } @else {
                    <p class="max-w-[60ch] text-text-2">{{ 'home.chartEmpty' | translate }}</p>
                  }
                </div>
              } @else {
                <p class="sr-only" role="status">{{ 'home.loading' | translate }}</p>
              }
            </app-panel>
          }
          @if (crm() && session.can('opportunity:read')) {
            <app-crm-summary />
          }
        </div>
        @if (tasks()) {
          <app-today-tasks class="min-w-0 max-[1159px]:order-first" />
        }
      </div>
    } @else {
      <div class="flex flex-col items-start gap-4">
        <p class="text-text-2">{{ 'home.intro' | translate }}</p>
        <a appButton variant="primary" routerLink="/empresas">
          <app-icon name="lucideBuilding2" />{{ 'home.goToCompanies' | translate }}
        </a>
      </div>
    }
  `,
})
export class HomePage {
  protected readonly session = inject(Session);
  private readonly api = inject(InvoicesService);
  private readonly translate = inject(TranslateService);
  private readonly i18n = inject(I18n);
  private readonly language = toSignal(this.translate.stream('home.title'));

  protected readonly firstName = computed(() => {
    const user = this.session.user();
    return user?.name?.split(' ')[0] || user?.username || '';
  });
  /** CRM contratado: bloques comerciales del inicio (pasos 2.7 y 2.9). */
  protected readonly crm = computed(() => this.session.hasModule('crm'));
  protected readonly invoicing = computed(
    () => this.session.hasModule('invoicing') && this.session.can('invoice:read'),
  );

  protected readonly tasks = computed(() => this.crm() && this.session.can('activity:read'));

  /** «Miércoles, 23 de diciembre». */
  protected readonly today = computed(() => {
    const date = new Intl.DateTimeFormat(this.i18n.current(), {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(new Date());
    return date.charAt(0).toUpperCase() + date.slice(1);
  });

  protected readonly summary = rxResource({
    params: () => this.invoicing(),
    stream: ({ params }) => (params ? this.api.getInvoiceSummary() : of(null)),
  });

  protected readonly figures = computed<Figure[]>(() => {
    this.language();
    const summary = this.summary.value();
    if (!summary) {
      return [];
    }
    const language = this.i18n.current();
    const month = new Intl.DateTimeFormat(language, { month: 'long' }).format(
      new Date(`${summary.month}-01T12:00:00`),
    );
    return [
      {
        label: this.translate.instant('home.invoiced', { month }),
        value: formatMoney(summary.invoicedThisMonth, language),
        detail: this.translate.instant('home.invoiceCount', { count: summary.invoicesThisMonth }),
      },
      {
        label: this.translate.instant('home.outstanding'),
        value: formatMoney(summary.outstanding, language),
      },
      {
        label: this.translate.instant('home.overdue'),
        value: formatMoney(summary.overdue, language),
        detail: this.translate.instant('home.overdueCount', { count: summary.overdueCount }),
        tone: summary.overdueCount > 0 ? 'err' : 'neutral',
      },
    ];
  });

  protected readonly bars = computed<ChartBar[]>(() => {
    const language = this.i18n.current();
    const format = new Intl.DateTimeFormat(language, { month: 'short' });
    return (this.summary.value()?.monthly ?? []).map((point) => ({
      label: format.format(new Date(`${point.month}-01T12:00:00`)),
      value: Number(point.invoiced.amount),
    }));
  });

  /** Sin nada facturado en seis meses el gráfico no dice nada (y su eje sería 0 €, 1 €…): se explica con texto. */
  protected readonly hasInvoiced = computed(() => this.bars().some((bar) => bar.value > 0));

  protected readonly axisMoney = computed(() => {
    const format = new Intl.NumberFormat(this.i18n.current(), {
      style: 'currency',
      currency: 'EUR',
      maximumFractionDigits: 0,
      useGrouping: true,
    });
    return (value: number) => format.format(value);
  });
}
