import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export interface Figure {
  /** Qué se mide, ya traducido: «Facturado en noviembre». */
  label: string;
  /** La cifra ya formateada: «12.430,50 €». */
  value: string;
  /** Contexto bajo la cifra: «8 facturas». */
  detail?: string;
  /** `err` para lo que pide atención (vencidas con importe). */
  tone?: 'neutral' | 'err';
}

/**
 * Cifras clave en una fila, separadas por filetes y sin cajas: se leen de un vistazo y se comparan entre sí. En
 * estrecho son renglones, con la cifra a la derecha. Es una lista de definición, así el lector de pantalla las lee como
 * «etiqueta: valor». El tono rojo siempre va acompañado de texto.
 *
 *   <app-figures [figures]="figures()" />
 */
@Component({
  selector: 'app-figures',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: '@container block' },
  template: `
    <dl
      class="flex flex-col divide-y divide-border @min-[560px]:flex-row @min-[560px]:divide-x @min-[560px]:divide-y-0"
    >
      @for (figure of figures(); track figure.label) {
        <div
          class="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] content-start items-baseline gap-x-4 gap-y-0.5 py-3 first:pt-0 last:pb-0 @min-[560px]:grid-cols-1 @min-[560px]:px-6 @min-[560px]:py-0 @min-[560px]:first:pl-0 @min-[560px]:last:pr-0"
        >
          <dt class="text-small text-text-2">{{ figure.label }}</dt>
          <dd
            class="num wide text-h2 font-semibold whitespace-nowrap @min-[560px]:text-figure"
            [class.text-err]="figure.tone === 'err'"
          >
            {{ figure.value }}
          </dd>
          @if (figure.detail) {
            <dd class="col-start-1 text-small text-text-2">{{ figure.detail }}</dd>
          }
        </div>
      }
    </dl>
  `,
})
export class Figures {
  readonly figures = input.required<readonly Figure[]>();
}
