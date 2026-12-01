import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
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
 * Gráfico de barras del lienzo (paso 1.21, facturación de los últimos seis meses) con TanStack Charts. Barras en el
 * color de acento con esquinas redondeadas y el eje vertical formateado como quien lo usa diga. Para lectores de
 * pantalla lleva un nombre y, debajo, la tabla con los mismos datos (los gráficos no son la única vía al dato).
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
  /** Formato de los valores del eje y de la tabla. */
  readonly format = input<(value: number) => string>((value) => String(value));

  protected readonly options = computed(() => {
    const bars = [...this.bars()];
    const format = this.format();
    return {
      ariaLabel: this.label(),
      aspectRatio: 16 / 7,
      definition: defineChart(({ width }: { width: number }) => ({
        marks: [
          barY(bars, {
            x: 'label',
            y: 'value',
            fill: 'var(--accent)',
            radius: 3,
            maxThickness: 48,
          }),
        ],
        scales: {
          x: { scale: () => scaleBand().padding(0.3) },
          y: {
            scale: scaleLinear,
            nice: true,
            grid: true,
            axis: { ticks: { count: width < 480 ? 3 : 5, format } },
          },
        },
      })),
    };
  });
}
