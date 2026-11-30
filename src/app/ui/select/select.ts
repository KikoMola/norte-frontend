import { Directive, inject } from '@angular/core';
import { NgpNativeSelect } from 'ng-primitives/select';

import { Field } from '../field/field';
import { CONTROL_CLASSES } from '../input/input';

/**
 * Desplegable del lienzo (paso 1.9) sobre un `<select>` nativo con el primitivo `ngpNativeSelect` de Angular
 * Primitives: mismo alto, borde y foco que app-input. Ser nativo le da gratis el teclado, el lector de pantalla y
 * la lista del sistema en el móvil; el primitivo añade los estados de interacción y, dentro de un app-field, el id
 * y los atributos ARIA.
 *
 *   <select appSelect formControlName="language"><option value="es">Español</option>…</select>
 *
 * La búsqueda entre muchas opciones (cliente, producto) es app-combobox, del paso 1.18.
 */
@Directive({
  selector: 'select[appSelect]',
  hostDirectives: [
    { directive: NgpNativeSelect, inputs: ['id', 'ngpNativeSelectDisabled: disabled'] },
  ],
  host: {
    class: `h-10 cursor-pointer pl-3 pr-8 data-disabled:cursor-default ${CONTROL_CLASSES}`,
    '[attr.aria-required]': 'field?.required() ? "true" : null',
  },
})
export class Select {
  protected readonly field = inject(Field, { optional: true });
}
