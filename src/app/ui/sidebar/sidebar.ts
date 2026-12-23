import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { NgpButton } from 'ng-primitives/button';

import { Icon, IconName } from '../icon/icon';
import { Logo } from '../logo/logo';
import { Tooltip } from '../tooltip/tooltip';

export interface NavItem {
  /** Clave de traducción. */
  label: string;
  icon: IconName;
  route: string;
  /** Activo solo con la ruta exacta (Inicio). */
  exact?: boolean;
}

export interface NavGroup {
  /** Clave de traducción del título del grupo (CRM, Ventas…). Sin título, los elementos van sueltos. */
  title?: string;
  items: NavItem[];
}

/**
 * Barra lateral (paso 0.27): 232 px, contraíble a 64 px solo con iconos (Ctrl B), sobre la piedra del marco. La sección
 * actual es un bloque amarillo: la flecha que dice «estás aquí».
 * Contraída, las etiquetas siguen disponibles para lectores de pantalla y aparecen como app-tooltip (primitivo
 * `ngpTooltipTrigger`) al pasar el ratón o enfocar con el teclado. El botón de contraer es un `ngpButton`.
 *
 * Huecos: `[sidebarTop]` bajo la marca (el buscador) y `[sidebarEnd]` al pie (la cuenta).
 */
@Component({
  selector: 'app-sidebar',
  imports: [Icon, Logo, NgpButton, RouterLink, RouterLinkActive, Tooltip, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block h-full',
    '(document:keydown)': 'onKeydown($event)',
  },
  template: `
    <nav
      class="flex h-full flex-col overflow-y-auto bg-bg px-3 py-4 transition-[width] duration-150 max-[900px]:w-full"
      [class]="collapsed() ? 'w-16 items-center' : 'w-58'"
      [attr.aria-label]="label()"
    >
      <div
        class="mb-4 flex w-full items-center gap-1"
        [class]="collapsed() ? 'flex-col gap-3' : 'justify-between pl-2'"
      >
        <a
          routerLink="/"
          class="flex min-w-0 items-center gap-2.5 text-text no-underline"
          [attr.aria-label]="homeLabel()"
        >
          <app-logo />
          <span class="wide text-brand font-bold" [class.sr-only]="collapsed()">{{ brand() }}</span>
        </a>
        @if (collapsible()) {
          <button
            ngpButton
            type="button"
            class="grid size-8 shrink-0 cursor-pointer place-items-center rounded-r text-text-2 data-hover:bg-surface-3 data-hover:text-text"
            [attr.aria-expanded]="!collapsed()"
            [attr.aria-label]="collapsed() ? expandLabel() : collapseLabel()"
            aria-keyshortcuts="Control+B"
            [appTooltip]="(collapsed() ? expandLabel() : collapseLabel()) + ' · Ctrl B'"
            appTooltipPlacement="right"
            (click)="toggle()"
          >
            <app-icon [name]="collapsed() ? 'lucidePanelLeftOpen' : 'lucidePanelLeftClose'" />
          </button>
        }
      </div>

      <ng-content select="[sidebarTop]" />

      <div class="flex w-full flex-col gap-5 pt-5" [class.items-center]="collapsed()">
        @for (group of groups(); track $index) {
          <div
            class="flex w-full flex-col gap-0.5"
            [class]="
              collapsed()
                ? 'items-center ' + ($first ? '' : 'border-t border-border-strong/40 pt-5')
                : ''
            "
          >
            @if (group.title) {
              <span
                class="px-2.5 pb-1 text-micro font-medium text-text-2"
                [class.sr-only]="collapsed()"
                >{{ group.title | translate }}</span
              >
            }
            @for (item of group.items; track item.route) {
              <a
                class="relative flex h-9 items-center gap-2.5 rounded-r px-2.5 text-body font-medium text-text no-underline transition-colors duration-100 hover:bg-surface-3 max-[900px]:h-11"
                [class]="collapsed() ? 'w-10 justify-center px-0' : 'w-full'"
                [routerLink]="item.route"
                routerLinkActive="!bg-mark font-semibold !text-on-mark"
                [routerLinkActiveOptions]="{ exact: !!item.exact }"
                ariaCurrentWhenActive="page"
                [appTooltip]="item.label | translate"
                appTooltipPlacement="right"
                [appTooltipDisabled]="!collapsed()"
              >
                <app-icon [name]="item.icon" [size]="17" />
                <span class="truncate" [class.sr-only]="collapsed()">{{
                  item.label | translate
                }}</span>
              </a>
            }
          </div>
        }
      </div>

      <div class="mt-auto w-full pt-6 empty:hidden">
        <ng-content select="[sidebarEnd]" />
      </div>
    </nav>
  `,
})
export class Sidebar {
  readonly groups = input.required<NavGroup[]>();
  readonly collapsed = model(false);
  readonly label = input.required<string>();
  readonly brand = input('Norte');
  readonly homeLabel = input.required<string>();
  readonly collapseLabel = input.required<string>();
  readonly expandLabel = input.required<string>();
  /** Con `false` (el cajón del móvil) no hay botón de contraer ni atajo Ctrl B. */
  readonly collapsible = input(true);

  toggle(): void {
    this.collapsed.update((collapsed) => !collapsed);
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (
      this.collapsible() &&
      (event.ctrlKey || event.metaKey) &&
      !event.altKey &&
      !event.shiftKey &&
      event.key.toLowerCase() === 'b'
    ) {
      event.preventDefault();
      this.toggle();
    }
  }
}
