import { ChangeDetectionStrategy, Component, booleanAttribute, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icon } from '../icon/icon';

/**
 * Cabecera de página: título (h1) y acciones a la derecha, fija arriba en escritorio para que la acción principal
 * esté siempre a mano. Ocupa todo el ancho de la hoja: sangra los márgenes (`--gutter`) que pone el shell.
 *
 *   <app-page-header heading="Nueva factura" back="Facturas" backLink="/facturas">
 *     <button appButton variant="primary">Emitir</button>
 *   </app-page-header>
 *
 * Huecos: `[headerTop]` sobre el título (migas de pan), `[headerBadge]` junto a él (estado) y `[headerMeta]` debajo.
 */
@Component({
  selector: 'app-page-header',
  imports: [Icon, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class:
      '-mx-(--gutter,0px) flex min-h-18 flex-wrap items-center justify-between gap-x-6 gap-y-3 relative bg-surface px-(--gutter,0px) py-4 max-[900px]:min-h-0',
    '[class]':
      'floating() ? "z-10 min-[901px]:[@media(min-height:640px)]:sticky min-[901px]:[@media(min-height:640px)]:top-0" : ""',
  },
  styles: `
    /* El filete solo sale cuando algo pasa por debajo; sin container queries de scroll, se queda fijo. */
    :host::after {
      position: absolute;
      inset: auto 0 0;
      border-bottom: 1px solid var(--border);
      content: '';
    }
    @supports (container-type: scroll-state) {
      :host {
        container-type: scroll-state;
      }
      :host::after {
        border-color: transparent;
      }
      @container scroll-state(stuck: top) {
        :host::after {
          border-color: var(--border);
        }
      }
    }
  `,
  template: `
    <div class="flex min-w-0 flex-col gap-1">
      <ng-content select="[headerTop]" />
      @if (back()) {
        <a
          class="-ml-1 inline-flex items-center gap-0.5 self-start text-small font-medium text-text-2 no-underline hover:text-text hover:underline"
          [routerLink]="backLink()"
        >
          <app-icon name="lucideChevronLeft" [size]="16" />{{ back() }}
        </a>
      }
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h1 class="text-h1 text-balance">{{ heading() }}</h1>
        <ng-content select="[headerBadge]" />
      </div>
      @if (description()) {
        <p class="num text-text-2">{{ description() }}</p>
      }
      <ng-content select="[headerMeta]" />
    </div>
    <div class="flex flex-wrap items-center gap-2 empty:hidden">
      <ng-content />
    </div>
  `,
})
export class PageHeader {
  readonly heading = input.required<string>();
  /** Nombre de la página de la que cuelga esta, ya traducido; se pinta como enlace para volver. */
  readonly back = input<string>();
  readonly backLink = input<string | readonly unknown[]>('..');
  /** Línea bajo el título con el resumen de la página (paso 2.6: «24 abiertas por 156.900 €…»). */
  readonly description = input<string>();
  /** Fija arriba al desplazarse (escritorio). Las fichas con cabecera alta la dejan ir. */
  readonly floating = input(true, { transform: booleanAttribute });
}
