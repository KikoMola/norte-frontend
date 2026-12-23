import { Directive, booleanAttribute, inject, input } from '@angular/core';
import { NgpInput } from 'ng-primitives/input';

import { Field } from '../field/field';

/**
 * Clases compartidas por los controles de texto (app-input, app-textarea, app-select): borde fuerte, foco con
 * contorno de tinta y estado inválido en rojo. Sin ancho: lo decide cada control (app-select ocupa su hueco, y quien
 * lo pone en una barra de herramientas le da el suyo). Los estados salen de los atributos de Angular Primitives
 * (`data-hover`, `data-focus`, `data-disabled`) y de `aria-invalid`, que pone el `ngpFormField` del app-field.
 */
export const CONTROL_CLASSES =
  'rounded-r border border-border-strong bg-surface text-body text-text ' +
  'placeholder:text-text-3 data-hover:border-text-2 ' +
  'data-focus:border-accent data-focus:outline-2 data-focus:-outline-offset-1 data-focus:outline-accent ' +
  'data-disabled:border-border data-disabled:bg-surface-2 data-disabled:text-text-3 ' +
  'aria-invalid:border-err aria-invalid:shadow-[inset_0_0_0_1px_var(--err)]';

/**
 * Control de texto (paso 0.27): 40 px. Es un `ngpInput` de Angular Primitives: dentro de un app-field
 * se registra como su control y toma de él el id y los atributos ARIA.
 *
 *   <input appInput type="text" formControlName="name" />
 */
@Directive({
  selector: 'input[appInput]',
  hostDirectives: [{ directive: NgpInput, inputs: ['id', 'disabled'] }],
  host: {
    class: `h-10 w-full px-3 ${CONTROL_CLASSES}`,
    '[class.text-right]': 'numeric()',
    '[class.num]': 'numeric()',
    '[attr.aria-required]': 'field?.required() ? "true" : null',
  },
})
export class Input {
  protected readonly field = inject(Field, { optional: true });
  /** Cifras: alineadas a la derecha y tabulares. */
  readonly numeric = input(false, { transform: booleanAttribute });
}
