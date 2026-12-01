import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * Tecla o combinación de teclas (paso 2.8), como el «Ctrl K» de la barra superior del lienzo. Es un `<kbd>`, así el
 * lector de pantalla sabe que es una tecla.
 *
 *   <kbd appKbd>Ctrl K</kbd>
 */
@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'kbd[appKbd]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class:
      'inline-flex h-5 items-center rounded-sm border border-border-strong bg-surface-2 px-1.5 font-[inherit] text-[11px] font-medium text-text-2',
  },
  template: `<ng-content />`,
})
export class Kbd {}
