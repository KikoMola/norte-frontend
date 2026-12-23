import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';

import { Icon, type IconName } from '../icon/icon';

export interface SegmentedOption<T extends string = string> {
  value: T;
  /** Texto ya traducido. */
  label: string;
  icon?: IconName;
}

/**
 * Control segmentado: de dos a cuatro opciones excluyentes a la vista (la vista de una página, el filtro de estado de
 * una lista). Con más opciones, app-select. Son botones con `aria-pressed` en un grupo con nombre.
 *
 *   <app-segmented [(value)]="status" [options]="options()" [label]="'Mostrar' | translate" />
 */
@Component({
  selector: 'app-segmented',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'inline-flex h-10 max-w-full items-stretch gap-0.5 rounded-r bg-surface-3 p-0.5',
    role: 'group',
    '[attr.aria-label]': 'label()',
  },
  template: `
    @for (option of options(); track option.value) {
      <button
        type="button"
        class="inline-flex min-w-0 cursor-pointer items-center gap-2 rounded-[4px] px-3 text-body font-medium whitespace-nowrap text-text-2 transition-colors duration-100 hover:text-text aria-pressed:bg-surface aria-pressed:font-semibold aria-pressed:text-text aria-pressed:shadow-[0_0_0_1px_var(--border-strong)]"
        [attr.aria-pressed]="option.value === value()"
        (click)="value.set(option.value)"
      >
        @if (option.icon) {
          <app-icon class="max-[480px]:hidden" [name]="option.icon" />
        }
        {{ option.label }}
      </button>
    }
  `,
})
export class Segmented<T extends string = string> {
  readonly options = input.required<readonly SegmentedOption<T>[]>();
  readonly value = model.required<T>();
  /** Nombre del grupo para lectores de pantalla, ya traducido. */
  readonly label = input.required<string>();
}
