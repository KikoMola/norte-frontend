import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  computed,
  input,
} from '@angular/core';
import { barY, defineChart } from '@tanstack/charts';
import { Chart as TanstackChart } from '@tanstack/charts/angular';
import { scaleBand } from '@tanstack/charts/scales/band';
import { scaleLinear } from '@tanstack/charts/scales/linear';

export interface ChartBar {
  /** Etiqueta de la categoría, ya traducida y corta («nov»). */
  label: string;
  value: number;
}

/**
 * Gráfico de barras (paso 1.21, facturación de los últimos seis meses) con TanStack Charts. Barras en tinta y, con
 * `markLast`, la última (el mes en curso) en el amarillo de «estás aquí», con borde de tinta para que se distinga del
 * papel. Alto fijo: seis barras no necesitan media pantalla. Para lectores de pantalla lleva un nombre y, debajo, la
 * tabla con los mismos datos (los gráficos no son la única vía al dato).
 *
 *   <app-chart [bars]="bars()" [label]="'Facturado por mes' | translate" [format]="euros" />
 */
@Component({
  selector: 'app-chart',
  imports: [TanstackChart],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <tanstack-chart [options]="options()" />
    <table class="sr-only">
      <caption>
        {{
          label()
        }}
      </caption>
      <tbody>
        @for (bar of bars(); track bar.label) {
          <tr>
            <th scope="row">{{ bar.label }}</th>
            <td>{{ format()(bar.value) }}</td>
          </tr>
        }
      </tbody>
    </table>
  `,
})
export class Chart {
  readonly bars = input.required<readonly ChartBar[]>();
  /** Nombre accesible del gráfico, ya traducido. */
  readonly label = input.required<string>();
  /** Destaca la última barra: el periodo en curso. */
  readonly markLast = input(false, { transform: booleanAttribute });
  /** Formato de los valores del eje y de la tabla. */
  readonly format = input<(value: number) => string>((value) => String(value));

  protected readonly options = computed(() => {
    const last = this.markLast() ? this.bars().length - 1 : -1;
    const bars = this.bars().map((bar, index) => ({ ...bar, current: index === last }));
    const format = this.format();
    return {
      ariaLabel: this.label(),
      height: 220,
      definition: defineChart(() => ({
        marks: [
          barY(bars, {
            x: 'label',
            y: 'value',
            fill: (bar) => (bar.current ? 'var(--mark)' : 'var(--accent)'),
            stroke: (bar) => (bar.current ? 'var(--text)' : 'transparent'),
            strokeWidth: 1.5,
            maxThickness: 56,
          }),
        ],
        scales: {
          x: { scale: () => scaleBand().padding(0.3) },
          y: {
            scale: scaleLinear,
            nice: true,
            grid: true,
            axis: { ticks: { count: 3, format } },
          },
        },
      })),
    };
  });
}
