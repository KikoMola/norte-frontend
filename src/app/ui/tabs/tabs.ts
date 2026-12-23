import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import {
  NgpTabButton,
  NgpTabList,
  NgpTabPanel,
  NgpTabset,
  injectTabsetState,
} from 'ng-primitives/tabs';

export interface TabItem {
  /** Identificador de la pestaña; sirve también para los ids de pestaña y panel. */
  value: string;
  /** Texto ya traducido. */
  label: string;
  /** Cifra opcional junto a la etiqueta (p. ej. número de contactos). */
  count?: number | null;
}

/**
 * Pestañas (paso 1.10, ficha de empresa) sobre los primitivos `ngpTabset`, `ngpTabList`, `ngpTabButton` y
 * `ngpTabPanel` de Angular Primitives: roles tablist/tab/tabpanel, flechas, Inicio y Fin para moverse, y activación
 * al enfocar. El contenido proyectado se pinta en el panel de la pestaña activa.
 *
 * Con el router, la pestaña activa sale de la URL y al elegir otra se navega, así cada pestaña tiene su dirección:
 *
 *   <app-tabs [tabs]="tabs()" [value]="activeTab()" (valueChange)="go($event)" [label]="'…' | translate">
 *     <router-outlet />
 *   </app-tabs>
 */
@Component({
  selector: 'app-tabs',
  imports: [NgTemplateOutlet, NgpTabButton, NgpTabList, NgpTabPanel],
  changeDetection: ChangeDetectionStrategy.OnPush,
  hostDirectives: [
    {
      directive: NgpTabset,
      inputs: ['ngpTabsetValue: value'],
      outputs: ['ngpTabsetValueChange: valueChange'],
    },
  ],
  host: { class: 'flex flex-col gap-6' },
  template: `
    <div ngpTabList class="flex gap-6 overflow-x-auto" [attr.aria-label]="label()">
      @for (tab of tabs(); track tab.value) {
        <button
          ngpTabButton
          type="button"
          [ngpTabButtonValue]="tab.value"
          class="relative cursor-pointer whitespace-nowrap py-3 text-body font-medium text-text-2 outline-offset-[-2px] data-hover:text-text data-active:text-text data-active:after:absolute data-active:after:inset-x-0 data-active:after:bottom-0 data-active:after:h-[3px] data-active:after:bg-mark"
        >
          {{ tab.label }}
          @if (tab.count !== null && tab.count !== undefined) {
            <span class="num ml-1 text-small font-normal text-text-2">{{ tab.count }}</span>
          }
        </button>
      }
    </div>

    <ng-template #content><ng-content /></ng-template>
    @for (tab of tabs(); track tab.value) {
      <div ngpTabPanel [ngpTabPanelValue]="tab.value" class="not-data-active:hidden">
        @if (tab.value === active()) {
          <ng-container [ngTemplateOutlet]="content" />
        }
      </div>
    }
  `,
})
export class Tabs {
  readonly tabs = input.required<readonly TabItem[]>();
  /** Nombre del grupo de pestañas para lectores de pantalla, ya traducido. */
  readonly label = input.required<string>();

  private readonly tabset = injectTabsetState();
  protected readonly active = computed(() => this.tabset().value());
}
