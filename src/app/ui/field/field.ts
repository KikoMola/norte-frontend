import { ChangeDetectionStrategy, Component, booleanAttribute, input } from '@angular/core';
import { NgpDescription, NgpError, NgpFormField, NgpLabel } from 'ng-primitives/form-field';
import { TranslatePipe } from '@ngx-translate/core';

import { Icon } from '../icon/icon';

/**
 * Campo de formulario (paso 0.27): etiqueta 13/18 peso 500, control, ayuda y error.
 *
 * Es un `ngpFormField` de Angular Primitives: la etiqueta (`ngpLabel`), la ayuda (`ngpDescription`) y el error
 * (`ngpError`) se registran en él, y el control proyectado (input[appInput], app-select…) recibe solo su
 * `id`, `aria-labelledby`, `aria-describedby` y `aria-invalid`. El campo lee el estado del control de Angular Forms,
 * así que `aria-invalid` aparece cuando el control es inválido y está tocado, que es cuando se pasa `error`.
 *
 *   <app-field label="NIF" hint="Se guarda en mayúsculas" [error]="taxIdError()" required>
 *     <input appInput formControlName="taxId" />
 *   </app-field>
 */
@Component({
  selector: 'app-field',
  imports: [Icon, NgpDescription, NgpError, NgpLabel, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  hostDirectives: [NgpFormField],
  host: { class: 'flex min-w-0 flex-col gap-1.5' },
  template: `
    <!-- ngpLabel pone el atributo for con el id del control registrado en el campo. -->
    <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
    <label
      ngpLabel
      class="text-small font-medium text-text data-disabled:text-text-3"
      [class.sr-only]="labelHidden()"
    >
      {{ label() }}
      @if (required()) {
        <span class="ml-0.5 text-err" aria-hidden="true">*</span>
        <span class="sr-only">({{ 'ui.field.required' | translate }})</span>
      }
    </label>
    <ng-content />
    @if (error(); as error) {
      <span ngpError class="flex items-start gap-1.5 text-micro text-err">
        <app-icon name="lucideCircleAlert" [size]="14" class="mt-px" />
        {{ error }}
      </span>
    } @else if (hint()) {
      <span ngpDescription class="text-micro text-text-2">{{ hint() }}</span>
    }
  `,
})
export class Field {
  readonly label = input.required<string>();
  readonly hint = input<string>();
  /** La etiqueta solo para lectores de pantalla: en filas donde el contexto ya dice qué es cada campo. */
  readonly labelHidden = input(false, { transform: booleanAttribute });
  /** Mensaje de error ya traducido; se muestra cuando el control es inválido y está tocado. */
  readonly error = input<string | null>();
  readonly required = input(false, { transform: booleanAttribute });
}
