import { Directive, inject } from '@angular/core';
import { NgpTextarea } from 'ng-primitives/textarea';

import { Field } from '../field/field';
import { CONTROL_CLASSES } from '../input/input';

/**
 * Texto largo del lienzo (catálogo: editor de factura y ajustes): mismo borde, foco y estados que app-input, alto
 * mínimo de tres líneas y redimensionable solo en vertical. Es un `ngpTextarea` de Angular Primitives, así que
 * dentro de un app-field toma de él su id y sus atributos ARIA.
 *
 *   <textarea appTextarea formControlName="notes" rows="4"></textarea>
 */
@Directive({
  selector: 'textarea[appTextarea]',
  hostDirectives: [{ directive: NgpTextarea, inputs: ['id', 'disabled'] }],
  host: {
    class: `min-h-24 resize-y px-3 py-2 leading-normal ${CONTROL_CLASSES}`,
    '[attr.aria-required]': 'field?.required() ? "true" : null',
  },
})
export class Textarea {
  protected readonly field = inject(Field, { optional: true });
}
