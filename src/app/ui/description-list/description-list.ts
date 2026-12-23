import {
  ChangeDetectionStrategy,
  Component,
  Directive,
  booleanAttribute,
  input,
} from '@angular/core';

/**
 * Lista de datos «etiqueta: valor» (paso 1.10, resumen de la ficha), con las etiquetas en columna a la izquierda: se
 * recorre de arriba abajo sin saltos. Es un `<dl>` nativo: los lectores de pantalla anuncian cada término con su valor. No tiene comportamiento, así que no lleva primitivo.
 *
 *   <dl appDescriptionList>
 *     <div appDescription term="NIF" numeric>B46218734</div>
 *     <div appDescription term="Teléfono" [empty]="!company.phone">{{ company.phone }}</div>
 *   </dl>
 */
@Directive({
  selector: 'dl[appDescriptionList]',
  host: { class: 'flex flex-col gap-3' },
})
export class DescriptionList {}

/** Un par término y valor; va dentro de un `dl[appDescriptionList]` (un `<div>` es hijo válido de `<dl>`). */
@Component({
  // Componente de atributo a propósito: dentro de un <dl> solo valen <div>, <dt> y <dd>.
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'div[appDescription]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'grid grid-cols-[min(38%,180px)_minmax(0,1fr)] items-baseline gap-x-4' },
  template: `
    <dt class="text-text-2">{{ term() }}</dt>
    <dd class="min-w-0 wrap-anywhere" [class.num]="numeric()">
      @if (empty()) {
        <span class="text-text-2">{{ emptyText() }}</span>
      } @else {
        <ng-content />
      }
    </dd>
  `,
})
export class Description {
  /** Término, ya traducido. */
  readonly term = input.required<string>();
  /** Cifras tabulares (NIF, teléfono, importes). */
  readonly numeric = input(false, { transform: booleanAttribute });
  /** Sin valor: se muestra `emptyText` en lugar del contenido. */
  readonly empty = input(false, { transform: booleanAttribute });
  readonly emptyText = input('—');
}
