import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { type Opportunity } from '../../api';
import { I18n } from '../../core/i18n/i18n';
import { formatDate, formatMoney } from '../../core/i18n/format';
import { Icon } from '../../ui/icon/icon';

/** Hoy en formato ISO (fecha local del navegador), para saber si el cierre previsto ya ha pasado. */
export function todayIso(): string {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Iniciales del responsable para el avatar: «Ana Acme» → «AA». */
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join('');
}

/**
 * Tarjeta de una oportunidad como en el lienzo: título (enlace a su ficha), empresa e importe, y cierre previsto con
 * el responsable. Un cierre previsto ya pasado se marca en rojo y con texto («retrasada»), nunca solo con color.
 */
@Component({
  selector: 'app-opportunity-card',
  imports: [Icon, RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-2' },
  template: `
    @let deal = opportunity();
    <a
      class="font-medium text-text hover:underline focus-visible:outline-2 focus-visible:outline-accent"
      [routerLink]="['/oportunidades', deal.id]"
      >{{ deal.title }}</a
    >
    <span class="flex items-baseline justify-between gap-2 text-small text-text-2">
      @if (showCompany()) {
        <span class="truncate">{{ deal.companyName }}</span>
      } @else {
        <span>{{ deal.stageName }}</span>
      }
      <span class="font-medium text-text tabular-nums">{{ amount() }}</span>
    </span>
    <span class="flex items-center justify-between gap-2 text-small text-text-2">
      @if (deal.status === 'won') {
        <span class="inline-flex items-center gap-1 text-ok">
          <app-icon name="lucideCircleCheck" [size]="14" />{{
            'opportunities.board.wonOn' | translate: { date: closedOn() }
          }}
        </span>
      } @else if (overdue()) {
        <span class="inline-flex items-center gap-1 text-err">
          <app-icon name="lucideClock" [size]="14" />{{
            'opportunities.board.overdue' | translate: { date: closeDate() }
          }}
        </span>
      } @else {
        <span class="inline-flex items-center gap-1">
          <app-icon name="lucideClock" [size]="14" />{{
            'opportunities.board.close' | translate: { date: closeDate() }
          }}
        </span>
      }
      <span
        class="inline-flex size-6 items-center justify-center rounded-full bg-surface-3 text-[11px] font-semibold text-text"
        [attr.title]="deal.ownerName"
        ><span class="sr-only">{{ deal.ownerName }}</span
        ><span aria-hidden="true">{{ ownerInitials() }}</span></span
      >
    </span>
  `,
})
export class OpportunityCard {
  private readonly i18n = inject(I18n);

  readonly opportunity = input.required<Opportunity>();
  /** En la ficha de empresa no hace falta repetir la empresa: se enseña la etapa. */
  readonly showCompany = input(true);

  protected readonly amount = computed(() =>
    formatMoney(this.opportunity().amount, this.i18n.current()),
  );
  protected readonly closeDate = computed(() =>
    formatDate(this.opportunity().expectedCloseDate, this.i18n.current()),
  );
  protected readonly closedOn = computed(() =>
    formatDate((this.opportunity().closedAt ?? '').slice(0, 10), this.i18n.current()),
  );
  protected readonly overdue = computed(
    () => this.opportunity().status === 'open' && this.opportunity().expectedCloseDate < todayIso(),
  );
  protected readonly ownerInitials = computed(() => initials(this.opportunity().ownerName));
}
