import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export interface TotalsRow {
  /** Texto ya traducido: «Base imponible», «IVA 21 % s/ 240,00 €». */
  label: string;
  /** Importe ya formateado: «50,40 €». */
  amount: string;
}

/**
 * Totales de una factura (paso 1.18): filas del desglose y el total destacado, alineados a la derecha en cifras
 * tabulares. Es una lista de definición: el lector de pantalla anuncia cada concepto con su importe.
 *
 *   <app-totals [rows]="rows()" [totalLabel]="'Total' | translate" [total]="total()" />
 */
@Component({
  selector: 'app-totals',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <dl class="ml-auto flex w-full max-w-[380px] flex-col gap-2 text-body">
      @for (row of rows(); track $index) {
        <div class="flex items-baseline justify-between gap-4">
          <dt class="text-text-2">{{ row.label }}</dt>
          <dd class="num whitespace-nowrap">{{ row.amount }}</dd>
        </div>
      }
      <div class="mt-1 flex items-baseline justify-between gap-4 border-t-2 border-text pt-3">
        <dt class="font-semibold">{{ totalLabel() }}</dt>
        <dd class="num wide whitespace-nowrap text-h1 font-semibold">{{ total() }}</dd>
      </div>
    </dl>
  `,
})
export class Totals {
  readonly rows = input.required<readonly TotalsRow[]>();
  readonly totalLabel = input.required<string>();
  /** Total ya formateado. */
  readonly total = input.required<string>();
}
