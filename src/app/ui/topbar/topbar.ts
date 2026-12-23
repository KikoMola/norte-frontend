import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * Barra superior del móvil: 56 px, fija arriba, sobre la piedra del marco. En escritorio no existe: la marca, el
 * buscador y la cuenta viven en la barra lateral y la hoja de trabajo gana esa altura.
 * Contenido a la izquierda (proyección por defecto) y acciones a la derecha ([topbarEnd]).
 */
@Component({
  selector: 'app-topbar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'sticky top-0 z-[15] flex h-14 items-center gap-2 border-b border-border bg-bg px-2',
    role: 'banner',
  },
  template: `
    <ng-content />
    <div class="ml-auto flex items-center gap-1"><ng-content select="[topbarEnd]" /></div>
  `,
})
export class Topbar {}
