import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  forwardRef,
  inject,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { NgpCheckbox, injectCheckboxState } from 'ng-primitives/checkbox';

import { Icon } from '../icon/icon';

/**
 * Casilla del lienzo (catálogo: editor de factura y ajustes) sobre el primitivo `ngpCheckbox` de Angular Primitives:
 * el propio elemento es el `role="checkbox"`, con `aria-checked`, foco y Espacio para marcar. El texto proyectado es
 * su etiqueta (y su nombre accesible). Funciona con Angular Forms.
 *
 *   <app-checkbox formControlName="isDefault">Por defecto</app-checkbox>
 */
@Component({
  selector: 'app-checkbox',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  hostDirectives: [
    {
      directive: NgpCheckbox,
      inputs: ['ngpCheckboxChecked: checked', 'ngpCheckboxDisabled: disabled'],
      outputs: ['ngpCheckboxCheckedChange: checkedChange'],
    },
  ],
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => Checkbox), multi: true }],
  host: {
    class:
      'group inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-r text-body text-text outline-none ' +
      'data-disabled:cursor-default data-disabled:text-text-3',
    '(focusout)': 'onTouched()',
  },
  template: `
    <span
      class="grid size-4 shrink-0 place-items-center rounded-sm border border-border-strong bg-surface text-on-accent group-data-hover:border-text-2 group-data-checked:border-accent group-data-checked:bg-accent group-data-focus-visible:outline-2 group-data-focus-visible:outline-offset-2 group-data-focus-visible:outline-accent group-data-disabled:border-border group-data-disabled:bg-surface-2"
      aria-hidden="true"
    >
      @if (checked()) {
        <app-icon name="lucideCheck" [size]="12" />
      }
    </span>
    <ng-content />
  `,
})
export class Checkbox implements ControlValueAccessor {
  private readonly state = injectCheckboxState();
  protected readonly checked = computed(() => !!this.state().checked());

  private onChange: (checked: boolean) => void = () => undefined;
  protected onTouched: () => void = () => undefined;
  private writing = false;

  constructor() {
    const subscription = this.state().checkedChange.subscribe((checked) => {
      if (!this.writing) {
        this.onChange(!!checked);
      }
    });
    inject(DestroyRef).onDestroy(() => subscription.unsubscribe());
  }

  writeValue(checked: boolean | null): void {
    this.writing = true;
    this.state().setChecked(!!checked);
    this.writing = false;
  }

  registerOnChange(fn: (checked: boolean) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(disabled: boolean): void {
    this.state().setDisabled(disabled);
  }
}
