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
 * Cifras clave del inicio (paso 1.21): tarjetas con la etiqueta, la cifra en Plex con números tabulares y un detalle.
 * Es una lista de definición, así el lector de pantalla las lee como «etiqueta: valor». El tono rojo siempre va
 * acompañado de texto.
 *
 *   <app-figures [figures]="figures()" />
 */
@Component({
  selector: 'app-figures',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <dl class="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-4">
      @for (figure of figures(); track figure.label) {
        <div class="flex flex-col gap-1 rounded-lg border border-border bg-surface px-5 py-4">
          <dt class="text-small text-text-2">{{ figure.label }}</dt>
          <dd
            class="num text-figure font-semibold tracking-[-0.01em]"
            [class.text-err]="figure.tone === 'err'"
          >
            {{ figure.value }}
          </dd>
          @if (figure.detail) {
            <dd class="text-small text-text-2">{{ figure.detail }}</dd>
          }
        </div>
      }
    </dl>
  `,
})
export class Figures {
  readonly figures = input.required<readonly Figure[]>();
}
