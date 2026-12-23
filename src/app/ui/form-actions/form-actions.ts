import { ChangeDetectionStrategy, Component, booleanAttribute, input } from '@angular/core';

/**
 * Pie de un formulario, fijo abajo mientras se rellena: guardar queda siempre a la vista. Las acciones van a la
 * izquierda, bajo los campos: es donde acaba la lectura y no las tapan los avisos, que salen abajo a la derecha.
 * Primero la principal. Con `split` se alinea con los campos de un app-panel `split`.
 *
 *   <app-form-actions split>
 *     <button appButton variant="primary" type="submit">Guardar</button>
 *     <a appButton variant="ghost" routerLink="..">Cancelar</a>
 *   </app-form-actions>
 */
@Component({
  selector: 'app-form-actions',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class:
      'sticky bottom-0 z-10 flex flex-wrap items-center gap-2 border-t border-border bg-surface py-4',
    '[class]': 'split() ? "min-[901px]:pl-[260px]" : ""',
  },
  template: `<ng-content />`,
})
export class FormActions {
  readonly split = input(false, { transform: booleanAttribute });
}
