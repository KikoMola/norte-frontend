import {
  ChangeDetectionStrategy,
  Component,
  Directive,
  booleanAttribute,
  input,
  signal,
} from '@angular/core';
import { injectOverlayContext } from 'ng-primitives/portal';
import { NgpTooltip, ngpTooltipTrigger, provideTooltipTriggerState } from 'ng-primitives/tooltip';

export type TooltipPlacement = 'top' | 'right' | 'bottom' | 'left';

/**
 * Burbuja del tooltip: superficie invertida (texto sobre fondo de texto), 12/16 peso 500, radio 4 px, como en el
 * lienzo. Es un `ngpTooltip`: Angular Primitives la posiciona con Floating UI, le da `role="tooltip"` y enlaza su id
 * en el `aria-describedby` del disparador.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  hostDirectives: [NgpTooltip],
  host: {
    class:
      'pointer-events-none absolute z-30 max-w-64 origin-(--ngp-tooltip-transform-origin) data-enter:animate-overlay-in data-exit:animate-overlay-out rounded-sm bg-text px-2 py-1.5 text-micro font-medium text-bg shadow-pop',
  },
  template: `{{ text() }}`,
})
export class TooltipContent {
  protected readonly text = injectOverlayContext<string>();
}

/**
 * Tooltip del lienzo (catálogo: factura emitida y cobro; primer uso, la barra lateral contraída). Directiva sobre el
 * elemento que lo dispara, con el primitivo `ngpTooltipTrigger`: aparece al pasar el ratón o al enfocar con el
 * teclado, se cierra con Escape y no tapa al disparador.
 *
 *   <button appButton iconOnly aria-label="Duplicar" appTooltip="Duplicar">…</button>
 *
 * Es información complementaria: lo imprescindible tiene que estar también en el nombre accesible del disparador.
 */
@Directive({
  selector: '[appTooltip]',
  providers: [provideTooltipTriggerState({ inherit: false })],
})
export class Tooltip {
  /** Texto ya traducido. */
  readonly text = input.required<string>({ alias: 'appTooltip' });
  readonly placement = input<TooltipPlacement>('top', { alias: 'appTooltipPlacement' });
  readonly disabled = input(false, { alias: 'appTooltipDisabled', transform: booleanAttribute });

  constructor() {
    ngpTooltipTrigger<string>({
      tooltip: signal(TooltipContent),
      context: this.text,
      placement: this.placement,
      disabled: this.disabled,
      offset: signal(8),
      showDelay: signal(300),
    });
  }
}
