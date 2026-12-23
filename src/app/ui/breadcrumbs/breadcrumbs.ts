import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  NgpBreadcrumbItem,
  NgpBreadcrumbLink,
  NgpBreadcrumbList,
  NgpBreadcrumbPage,
  NgpBreadcrumbSeparator,
  NgpBreadcrumbs,
} from 'ng-primitives/breadcrumbs';

import { Icon } from '../icon/icon';

export interface Breadcrumb {
  /** Texto ya traducido. */
  label: string;
  /** Destino; el último elemento es la página actual y no lo lleva. */
  link?: string | readonly unknown[];
}

/**
 * Migas de pan (paso 1.10, ficha de empresa) sobre los primitivos `ngpBreadcrumbs` de Angular Primitives:
 * navegación con nombre, lista ordenada, separadores ocultos al lector de pantalla y `aria-current="page"` en la
 * última.
 *
 *   <app-breadcrumbs [label]="'ui.breadcrumb' | translate" [items]="[{ label: 'Empresas', link: '/empresas' }, { label: company.name }]" />
 */
@Component({
  selector: 'app-breadcrumbs',
  imports: [
    Icon,
    NgpBreadcrumbItem,
    NgpBreadcrumbLink,
    NgpBreadcrumbList,
    NgpBreadcrumbPage,
    NgpBreadcrumbSeparator,
    RouterLink,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  hostDirectives: [NgpBreadcrumbs],
  host: { class: 'block text-small text-text-2', '[attr.aria-label]': 'label()' },
  template: `
    <ol ngpBreadcrumbList class="flex flex-wrap items-center gap-1.5">
      @for (item of items(); track $index; let last = $last) {
        <li ngpBreadcrumbItem class="flex min-w-0 items-center">
          @if (last || !item.link) {
            <span ngpBreadcrumbPage class="truncate">{{ item.label }}</span>
          } @else {
            <a ngpBreadcrumbLink [routerLink]="item.link" class="truncate font-medium">{{
              item.label
            }}</a>
          }
        </li>
        @if (!last) {
          <li ngpBreadcrumbSeparator class="flex items-center text-text-3">
            <app-icon name="lucideChevronRight" [size]="14" />
          </li>
        }
      }
    </ol>
  `,
})
export class Breadcrumbs {
  readonly items = input.required<readonly Breadcrumb[]>();
  /** Nombre de la navegación para lectores de pantalla, ya traducido. */
  readonly label = input.required<string>();
}
