import { ChangeDetectionStrategy, Component, Directive } from '@angular/core';
import { NgpMenu, NgpMenuItem, NgpMenuTrigger } from 'ng-primitives/menu';

/**
 * Menú de acciones (paso 1.18, factura emitida) sobre los primitivos `ngpMenu` de Angular Primitives: `role="menu"`,
 * flechas, Inicio, Fin y letras para moverse, Escape para cerrar y el foco de vuelta al botón.
 *
 *   <button appButton [appMenuTrigger]="actions">Acciones</button>
 *   <ng-template #actions>
 *     <app-menu>
 *       <button appMenuItem (click)="download()"><app-icon name="lucideDownload" />Descargar PDF</button>
 *     </app-menu>
 *   </ng-template>
 */
@Component({
  selector: 'app-menu',
  changeDetection: ChangeDetectionStrategy.OnPush,
  hostDirectives: [NgpMenu],
  host: {
    class:
      'absolute z-40 flex min-w-52 origin-(--ngp-menu-transform-origin) flex-col rounded-r border border-border bg-surface p-1 text-body text-text shadow-pop outline-none data-enter:animate-overlay-in data-exit:animate-overlay-out',
  },
  template: '<ng-content />',
})
export class Menu {}

/** Una acción del menú: un `ngpMenuItem` sobre el `<button>` nativo. */
@Directive({
  selector: 'button[appMenuItem]',
  hostDirectives: [{ directive: NgpMenuItem, inputs: ['ngpMenuItemDisabled: disabled'] }],
  host: {
    type: 'button',
    class:
      'flex min-h-9 w-full cursor-pointer items-center gap-2.5 rounded-sm px-2.5 text-left outline-none ' +
      'data-hover:bg-surface-2 data-focus-visible:bg-surface-2 data-press:bg-surface-3 ' +
      'data-disabled:cursor-default data-disabled:text-text-3',
  },
})
export class MenuItem {}

/** Abre un menú desde el elemento (normalmente un appButton). */
@Directive({
  selector: '[appMenuTrigger]',
  hostDirectives: [
    {
      directive: NgpMenuTrigger,
      inputs: [
        'ngpMenuTrigger: appMenuTrigger',
        'ngpMenuTriggerPlacement: appMenuTriggerPlacement',
      ],
    },
  ],
})
export class MenuTrigger {}
