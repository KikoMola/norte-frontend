import {
  ChangeDetectionStrategy,
  Component,
  Directive,
  booleanAttribute,
  input,
} from '@angular/core';

/**
 * Lista de datos «etiqueta: valor» del lienzo (paso 1.10, resumen de la ficha). Es un `<dl>` nativo: los lectores de
 * pantalla anuncian cada término con su valor. No tiene comportamiento, así que no lleva primitivo.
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
  template: `
    <dt class="text-small text-text-2">{{ term() }}</dt>
    <dd [class.num]="numeric()">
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
