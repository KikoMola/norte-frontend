import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  booleanAttribute,
  computed,
  inject,
  input,
} from '@angular/core';
import { NgpButton, injectButtonState } from 'ng-primitives/button';

import { Icon } from '../icon/icon';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'md' | 'sm';

/**
 * Los estados vienen de los atributos que pone ngpButton (`data-hover`, `data-press`, `data-disabled`,
 * `data-pending`), no de las pseudoclases: así un botón deshabilitado o pendiente no reacciona al ratón y el
 * hover no se queda pegado en pantallas táctiles.
 */
const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'border-transparent bg-accent text-on-accent data-hover:bg-accent-hover data-press:bg-accent-hover',
  secondary:
    'border-border-strong/60 bg-surface text-text data-hover:border-border-strong data-hover:bg-surface-2 data-press:bg-surface-3',
  ghost:
    'border-transparent bg-transparent text-text data-disabled:!border-transparent data-disabled:!bg-transparent data-hover:bg-surface-3/70 data-press:bg-surface-3',
  danger: 'border-transparent bg-err text-surface data-hover:opacity-90 data-press:opacity-80',
};

/**
 * Botón: 40 px (32 px en `sm`), radio 6 px, peso 600. El borde lo pone cada variante, nunca las clases comunes.
 * Se apoya en el primitivo `ngpButton` de Angular Primitives, que gestiona `disabled`, el estado pendiente (no
 * envía el formulario ni acepta clics y lo anuncia al lector de pantalla) y los estados de interacción. Se aplica a
 * un <button> o <a> nativo para conservar su semántica:
 *
 *   <button appButton variant="primary" type="submit" [loading]="saving()">Guardar</button>
 *   <button appButton variant="ghost" iconOnly aria-label="Cerrar"><app-icon name="lucideX" /></button>
 */
@Component({
  // Componente de atributo a propósito: se aplica al <button>/<a> nativo para conservar su semántica.
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'button[appButton], a[appButton]',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  hostDirectives: [{ directive: NgpButton, inputs: ['disabled', 'ngpButtonPending: loading'] }],
  host: {
    '[class]': 'classes()',
    '[attr.aria-busy]': 'pending() ? "true" : null',
  },
  template: `
    @if (pending()) {
      <app-icon name="lucideLoaderCircle" class="animate-spin" />
    }
    <ng-content />
  `,
})
export class Button {
  readonly variant = input<ButtonVariant>('secondary');
  readonly size = input<ButtonSize>('md');
  readonly iconOnly = input(false, { transform: booleanAttribute });

  private readonly state = injectButtonState();
  protected readonly pending = computed(() => this.state().pending());

  constructor() {
    // ngpButton anuncia su nombre al entrar y salir de «pendiente» con nodos que apuntan a su id durante 7 s. Si el
    // botón desaparece antes (guardar y navegar), esos nodos se quedarían sin nombre accesible: se retiran con él.
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const document = inject(DOCUMENT);
    inject(DestroyRef).onDestroy(() => {
      if (element.id) {
        document
          .querySelectorAll(`[data-ngp-button-announcer] [aria-labelledby="${element.id}"]`)
          .forEach((node) => node.remove());
      }
    });
  }

  protected readonly classes = computed(() => {
    const size = this.size() === 'sm' ? 'h-8 text-small' : 'h-10 text-body';
    const padding = this.iconOnly()
      ? this.size() === 'sm'
        ? 'w-8 px-0'
        : 'w-10 px-0'
      : this.size() === 'sm'
        ? 'px-3'
        : 'px-4';
    return [
      'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-r border',
      'font-semibold leading-none no-underline cursor-pointer select-none transition-colors duration-100',
      VARIANTS[this.variant()],
      'data-disabled:cursor-not-allowed data-disabled:border-border data-disabled:bg-surface-2 data-disabled:text-text-3',
      'data-disabled:opacity-100 data-pending:cursor-progress',
      size,
      padding,
    ].join(' ');
  });
}
