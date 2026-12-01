import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  forwardRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import {
  NgpCombobox,
  NgpComboboxButton,
  NgpComboboxDropdown,
  NgpComboboxInput,
  NgpComboboxOption,
  NgpComboboxPortal,
  injectComboboxState,
  provideComboboxConfig,
} from 'ng-primitives/combobox';

import { Icon } from '../icon/icon';

export interface ComboboxOption<T = string> {
  value: T;
  /** Texto principal, ya traducido; es lo que queda escrito al elegirla. */
  label: string;
  /** Dato secundario a la derecha (NIF, referencia, precio). */
  detail?: string;
}

/**
 * Búsqueda con lista (paso 1.18, editor de factura: cliente y producto) sobre los primitivos `ngpCombobox` de Angular
 * Primitives: el campo es un `role="combobox"` con `aria-activedescendant`, la lista se abre al escribir o con ↓, y
 * Intro elige. La búsqueda la hace quien lo usa: escucha `query` y pasa las `options` que correspondan, así sirve
 * para buscar en el servidor.
 *
 *   <app-combobox formControlName="customerId" [options]="customers()" [label]="customerName()"
 *                 (query)="customerQuery.set($event)" (picked)="onCustomer($event)" />
 *
 * `label` es el texto del valor actual cuando aún no está entre las opciones (al abrir una factura guardada).
 */
@Component({
  selector: 'app-combobox',
  imports: [
    Icon,
    NgpComboboxButton,
    NgpComboboxDropdown,
    NgpComboboxInput,
    NgpComboboxOption,
    NgpComboboxPortal,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  hostDirectives: [
    {
      directive: NgpCombobox,
      inputs: ['ngpComboboxValue: value', 'ngpComboboxDisabled: disabled'],
      outputs: ['ngpComboboxValueChange: valueChange'],
    },
  ],
  providers: [
    provideComboboxConfig({ placement: 'bottom-start', offset: 4 }),
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => Combobox), multi: true },
  ],
  host: { class: 'block' },
  template: `
    <div
      class="flex h-10 w-full items-center rounded-r border border-border-strong bg-surface text-body text-text hover:border-text-2 focus-within:border-accent focus-within:outline-2 focus-within:-outline-offset-1 focus-within:outline-accent has-aria-invalid:border-err has-aria-invalid:shadow-[inset_0_0_0_1px_var(--err)]"
    >
      <input
        ngpComboboxInput
        class="h-full min-w-0 flex-1 rounded-r bg-transparent px-3 outline-none placeholder:text-text-3"
        [value]="text()"
        [placeholder]="placeholder()"
        (input)="onInput($event)"
        (blur)="onBlur()"
      />
      <button
        ngpComboboxButton
        type="button"
        tabindex="-1"
        class="grid h-full w-9 shrink-0 cursor-pointer place-items-center text-text-2"
        [attr.aria-label]="toggleLabel()"
      >
        <app-icon name="lucideChevronDown" />
      </button>
    </div>

    <div
      *ngpComboboxPortal
      ngpComboboxDropdown
      class="absolute z-40 flex max-h-[min(320px,var(--ngp-combobox-available-height,320px))] w-(--ngp-combobox-width) min-w-64 origin-(--ngp-combobox-transform-origin) flex-col overflow-y-auto rounded-r border border-border bg-surface p-1 text-body text-text shadow-pop data-enter:animate-overlay-in data-exit:animate-overlay-out"
    >
      @for (option of options(); track $index) {
        <div
          ngpComboboxOption
          [ngpComboboxOptionValue]="option.value"
          class="flex min-h-9 shrink-0 cursor-pointer items-center gap-3 rounded-sm px-2.5 data-active:bg-surface-2"
        >
          <span class="min-w-0 flex-1 truncate">{{ option.label }}</span>
          @if (option.detail) {
            <span class="num shrink-0 text-small text-text-2">{{ option.detail }}</span>
          }
        </div>
      } @empty {
        <p class="px-2.5 py-2 text-text-2" role="status">{{ emptyText() }}</p>
      }
    </div>
  `,
})
export class Combobox<T = string> implements ControlValueAccessor {
  readonly options = input.required<readonly ComboboxOption<T>[]>();
  /** Texto del valor actual si no está entre las opciones, ya traducido. */
  readonly label = input('');
  readonly placeholder = input('');
  /** Texto cuando no hay resultados, ya traducido. */
  readonly emptyText = input('');
  /** Nombre del botón que abre la lista, ya traducido. */
  readonly toggleLabel = input('');

  /** Lo que se escribe, para buscar. */
  readonly query = output<string>();
  /** La opción elegida entera (para rellenar otros campos con ella). */
  readonly picked = output<ComboboxOption<T>>();

  private readonly state = injectComboboxState();
  protected readonly text = signal('');
  /** Texto de la opción elegida: el campo vuelve a él si se sale sin elegir otra. */
  private readonly chosenLabel = signal('');
  private readonly current = computed(() => this.state().value());

  private onChange: (value: T | null) => void = () => undefined;
  protected onTouched: () => void = () => undefined;
  private writing = false;

  constructor() {
    const subscription = this.state().valueChange.subscribe((value) => {
      if (this.writing) {
        return;
      }
      const option = this.options().find((candidate) => candidate.value === value);
      if (option) {
        this.chosenLabel.set(option.label);
        this.text.set(option.label);
        this.picked.emit(option);
      }
      this.onChange((value as T | undefined) ?? null);
    });
    inject(DestroyRef).onDestroy(() => subscription.unsubscribe());

    // El texto del valor actual llega de fuera (al cargar una factura) o de las opciones.
    effect(() => {
      const value = this.current();
      const fromOptions = this.options().find((option) => option.value === value)?.label;
      const label = fromOptions ?? this.label();
      if (value !== undefined && value !== null && label) {
        this.chosenLabel.set(label);
        if (!this.text()) {
          this.text.set(label);
        }
      }
    });
  }

  writeValue(value: T | null): void {
    this.writing = true;
    this.state().value.set(value ?? undefined);
    this.writing = false;
    if (value === null || value === undefined) {
      this.chosenLabel.set('');
      this.text.set('');
    }
  }

  registerOnChange(fn: (value: T | null) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(disabled: boolean): void {
    this.state().disabled.set(disabled);
  }

  protected onInput(event: Event): void {
    const text = (event.target as HTMLInputElement).value;
    this.text.set(text);
    this.query.emit(text.trim());
    // El primitivo no abre la lista al escribir: se abre aquí, como en su documentación.
    void this.state().openDropdown();
  }

  /** Al salir sin elegir, el campo vuelve a mostrar lo elegido (o se vacía si no hay nada). */
  protected onBlur(): void {
    this.onTouched();
    queueMicrotask(() => {
      if (!this.state().open()) {
        this.text.set(this.chosenLabel());
      }
    });
  }
}
