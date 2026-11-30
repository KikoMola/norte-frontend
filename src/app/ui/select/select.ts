import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  forwardRef,
  inject,
  input,
  untracked,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import {
  NgpSelect,
  NgpSelectDropdown,
  NgpSelectOption,
  NgpSelectPortal,
  injectSelectState,
  provideSelectConfig,
} from 'ng-primitives/select';

import { Field } from '../field/field';
import { Icon } from '../icon/icon';
import { CONTROL_CLASSES } from '../input/input';

export interface SelectOption<T = unknown> {
  value: T;
  /** Texto ya traducido. */
  label: string;
  disabled?: boolean;
}

/** Tiempo que se acumulan las letras tecleadas para buscar una opción («es» → España). */
const TYPEAHEAD_MS = 600;

const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase();

/**
 * Desplegable del lienzo (paso 1.9) sobre el primitivo `ngpSelect` de Angular Primitives: el disparador es un
 * combobox con `aria-activedescendant`, la lista (`ngpSelectDropdown`) se abre en el body con Floating UI y cada
 * opción es un `ngpSelectOption`. Así la lista lleva el estilo del lienzo en lugar de la del sistema operativo.
 *
 * Teclado: flechas, Inicio y Fin para moverse; Intro o Espacio para abrir y elegir; Escape o Tab para cerrar; y,
 * como en el `<select>` nativo, escribir las primeras letras salta a la opción (con la lista abierta o cerrada).
 * Funciona con Angular Forms y, dentro de un app-field, toma de él la etiqueta, la ayuda y el error.
 *
 *   <app-select formControlName="country" [options]="countries()" />
 */
@Component({
  selector: 'app-select',
  imports: [Icon, NgpSelectDropdown, NgpSelectOption, NgpSelectPortal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  hostDirectives: [
    {
      directive: NgpSelect,
      inputs: [
        'id',
        'ngpSelectValue: value',
        'ngpSelectDisabled: disabled',
        'ngpSelectCompareWith: compareWith',
      ],
      outputs: ['ngpSelectValueChange: valueChange'],
    },
  ],
  providers: [
    provideSelectConfig({ placement: 'bottom-start', offset: 4 }),
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => Select), multi: true },
  ],
  host: {
    class: `flex h-10 cursor-pointer items-center gap-2 pl-3 pr-2.5 text-left data-disabled:cursor-default data-open:border-accent ${CONTROL_CLASSES}`,
    '[attr.aria-required]': 'field?.required() ? "true" : null',
    '(keydown)': 'typeahead($event)',
    '(focusout)': 'onTouched()',
  },
  template: `
    <span class="min-w-0 flex-1 truncate" [class.text-text-3]="!selected()">
      {{ selected()?.label ?? placeholder() }}
    </span>
    <app-icon name="lucideChevronDown" class="text-text-2" />

    <div
      *ngpSelectPortal
      ngpSelectDropdown
      class="absolute z-40 flex origin-(--ngp-select-transform-origin) data-enter:animate-overlay-in data-exit:animate-overlay-out max-h-[min(320px,var(--ngp-select-available-height,320px))] w-(--ngp-select-width) min-w-48 flex-col overflow-y-auto rounded-r border border-border bg-surface p-1 text-body text-text shadow-pop outline-none"
    >
      @for (option of options(); track $index) {
        <div
          ngpSelectOption
          [ngpSelectOptionValue]="option.value"
          [ngpSelectOptionDisabled]="!!option.disabled"
          class="flex min-h-9 shrink-0 cursor-pointer items-center gap-2 rounded-sm px-2.5 data-active:bg-surface-2 data-selected:font-medium data-selected:text-accent-text data-disabled:cursor-default data-disabled:text-text-3"
        >
          <span class="min-w-0 flex-1 truncate">{{ option.label }}</span>
          <app-icon
            name="lucideCheck"
            class="invisible text-accent-text in-data-selected:visible"
          />
        </div>
      }
    </div>
  `,
})
export class Select<T = unknown> implements ControlValueAccessor {
  readonly options = input.required<readonly SelectOption<T>[]>();
  /** Texto cuando no hay nada elegido, ya traducido. */
  readonly placeholder = input('');

  protected readonly field = inject(Field, { optional: true });
  private readonly state = injectSelectState<T>();

  protected readonly selected = computed(() => {
    const state = this.state();
    const value = state.value();
    const compare = state.compareWith();
    return this.options().find((option) => compare(option.value, value)) ?? null;
  });

  private onChange: (value: T) => void = () => undefined;
  protected onTouched: () => void = () => undefined;
  private typed = '';
  private typedAt = 0;

  constructor() {
    const subscription = this.state().valueChange.subscribe((value) => this.onChange(value as T));
    inject(DestroyRef).onDestroy(() => subscription.unsubscribe());

    // Como el <select> nativo, la lista se abre mostrando la opción elegida. ngpSelect la activa al abrir, pero solo
    // desplaza la lista si ya está posicionada, y al activarla todavía no lo está: se hace aquí cuando lo esté.
    const document = inject(DOCUMENT);
    effect(() => {
      const state = this.state();
      const activeId = state.activeDescendantManager.id();
      if (activeId && state.open() && state.overlay()?.isPositioned()) {
        untracked(() => document.getElementById(activeId)?.scrollIntoView({ block: 'nearest' }));
      }
    });
  }

  writeValue(value: T): void {
    this.state().setValue(value, { emit: false });
  }

  registerOnChange(fn: (value: T) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(disabled: boolean): void {
    this.state().setDisabled(disabled);
  }

  /**
   * Búsqueda por letras: con la lista abierta marca la opción; cerrada, la elige directamente, como el nativo.
   * Empieza a buscar después de la opción actual, así que repetir la misma letra recorre las que empiezan por ella.
   */
  protected typeahead(event: KeyboardEvent): void {
    const state = this.state();
    if (
      event.key.length !== 1 ||
      event.key === ' ' ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      state.disabled()
    ) {
      return;
    }
    const now = Date.now();
    const repeated = now - this.typedAt < TYPEAHEAD_MS ? this.typed : '';
    this.typedAt = now;
    this.typed = repeated + normalize(event.key);
    const query = new Set(this.typed).size === 1 ? this.typed[0] : this.typed;

    // Mientras la lista hace su animación de salida sigue «abierta» para el primitivo, pero para quien teclea ya
    // está cerrada: la letra tiene que elegir la opción, no marcarla en una lista que se va.
    const open = state.open() && !state.overlay()?.isClosing();
    const options = this.options();
    const current = open
      ? state.activeDescendantManager.index()
      : options.findIndex((option) => option === this.selected());
    const start = query.length > 1 ? Math.max(current, 0) : current + 1;
    for (let step = 0; step < options.length; step++) {
      const index = (start + step) % options.length;
      const option = options[index];
      if (!option.disabled && normalize(option.label).startsWith(query)) {
        if (open) {
          state.activeDescendantManager.activateByIndex(index, { origin: 'keyboard' });
        } else {
          state.setValue(option.value);
        }
        event.preventDefault();
        return;
      }
    }
  }
}
