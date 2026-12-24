import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { DueItemsService, type TreasuryForecastWeek } from '../../api';
import { toProblem } from '../../core/http/http-context';
import { injectFormatter } from '../../core/i18n/formatter';
import { Chart } from '../../ui/chart/chart';
import { DataTable, DataTableCell, type DataTableColumn } from '../../ui/data-table/data-table';
import { type Figure, Figures } from '../../ui/figures/figures';
import { PageHeader } from '../../ui/page-header/page-header';
import { Panel } from '../../ui/panel/panel';
import { TreasuryNav } from './treasury-nav';

const WEEKS = 8;

/** Previsión de caja: con qué se cuenta hoy y cómo queda el saldo cada semana si se cobra y se paga a tiempo. */
@Component({
  selector: 'app-forecast-page',
  imports: [
    Chart,
    DataTable,
    DataTableCell,
    Figures,
    PageHeader,
    Panel,
    TranslatePipe,
    TreasuryNav,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-page-header [heading]="'treasury.title' | translate" />
    <app-treasury-nav />

    @if (figures().length) {
      <app-figures [figures]="figures()" />
      <app-panel
        [heading]="'treasury.forecast.balance' | translate"
        [description]="'treasury.forecast.help' | translate"
      >
        <app-chart
          class="max-w-[960px]"
          [bars]="bars()"
          [label]="'treasury.forecast.balance' | translate"
          [format]="euros"
        />
      </app-panel>
    }

    <app-data-table
      [columns]="columns()"
      [rows]="weeks()"
      [rowId]="rowId"
      [status]="status()"
      [traceId]="traceId()"
      [caption]="'treasury.forecast.caption' | translate"
      [paginated]="false"
      (retry)="forecast.reload()"
    >
      <ng-template appCell="balance" let-week>
        <span class="font-semibold" [class.text-err]="+week.balance.amount < 0">{{
          format.money(week.balance)
        }}</span>
      </ng-template>
    </app-data-table>
  `,
})
export class ForecastPage {
  private readonly api = inject(DueItemsService);
  private readonly translate = inject(TranslateService);
  protected readonly format = injectFormatter();

  protected readonly forecast = rxResource({
    stream: () => this.api.getTreasuryForecast({ weeks: WEEKS }),
  });
  private readonly value = computed(() =>
    this.forecast.hasValue() ? this.forecast.value() : undefined,
  );
  protected readonly status = computed(() =>
    this.forecast.isLoading() ? 'loading' : this.forecast.error() ? 'error' : 'ready',
  );
  protected readonly traceId = computed(() => toProblem(this.forecast.error())?.traceId);
  protected readonly weeks = computed(() => this.value()?.weeks ?? []);
  protected readonly rowId = (week: TreasuryForecastWeek) => week.from;
  protected readonly euros = (value: number) =>
    new Intl.NumberFormat(this.format.language(), {
      style: 'currency',
      currency: 'EUR',
      maximumFractionDigits: 0,
    }).format(value);

  protected readonly figures = computed<Figure[]>(() => {
    const forecast = this.value();
    this.format.language();
    if (!forecast) {
      return [];
    }
    const text = (key: string) => this.translate.instant(`treasury.forecast.${key}`) as string;
    const tone = (amount: string) => (Number(amount) > 0 ? 'err' : 'neutral');
    return [
      {
        label: text('today'),
        value: this.format.money(forecast.balance),
        detail: text('todayHelp'),
      },
      {
        label: text('overdueReceivable'),
        value: this.format.money(forecast.overdueReceivable),
        detail: text('overdueReceivableHelp'),
        tone: tone(forecast.overdueReceivable.amount),
      },
      {
        label: text('overduePayable'),
        value: this.format.money(forecast.overduePayable),
        detail: text('overduePayableHelp'),
        tone: tone(forecast.overduePayable.amount),
      },
    ];
  });

  protected readonly bars = computed(() =>
    this.weeks().map((week) => ({ label: this.day(week.to), value: Number(week.balance.amount) })),
  );

  protected readonly columns = computed<DataTableColumn<TreasuryForecastWeek>[]>(() => [
    {
      id: 'week',
      header: 'treasury.forecast.week',
      value: (week) => `${this.day(week.from)} – ${this.day(week.to)}`,
    },
    {
      id: 'receivable',
      header: 'treasury.forecast.receivable',
      value: (week) => this.format.money(week.receivable),
      numeric: true,
      secondary: true,
      labelled: true,
    },
    {
      id: 'payable',
      header: 'treasury.forecast.payable',
      value: (week) => this.format.money(week.payable),
      numeric: true,
      secondary: true,
      labelled: true,
    },
    {
      id: 'balance',
      header: 'treasury.forecast.balanceAfter',
      value: (week) => this.format.money(week.balance),
      numeric: true,
    },
  ]);

  /** «28 dic»: el año sobra a unas semanas vista. */
  private day(date: string): string {
    return new Intl.DateTimeFormat(this.format.language(), {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    }).format(new Date(`${date}T00:00:00Z`));
  }
}
