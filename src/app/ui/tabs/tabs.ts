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
 * Pestañas del lienzo (paso 1.10, ficha de empresa) sobre los primitivos `ngpTabset`, `ngpTabList`, `ngpTabButton` y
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
  host: { class: 'flex flex-col gap-4' },
  template: `
    <div
      ngpTabList
      class="flex gap-1 overflow-x-auto border-b border-border"
      [attr.aria-label]="label()"
    >
      @for (tab of tabs(); track tab.value) {
        <button
          ngpTabButton
          type="button"
          [ngpTabButtonValue]="tab.value"
          class="-mb-px cursor-pointer whitespace-nowrap rounded-t-r border-b-2 border-transparent px-3 py-2.5 text-body text-text-2 data-hover:text-text data-active:border-accent data-active:font-medium data-active:text-text"
        >
          {{ tab.label }}
          @if (tab.count !== null && tab.count !== undefined) {
            <span class="num ml-1 text-small text-text-2">{{ tab.count }}</span>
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
