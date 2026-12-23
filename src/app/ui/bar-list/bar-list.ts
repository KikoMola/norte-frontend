import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export interface BarListItem {
  id: string;
  /** Texto ya traducido. */
  label: string;
  /** Dato secundario junto a la etiqueta: cuántas hay. */
  detail?: string;
  /** Valor para el largo de la barra. */
  value: number;
  /** Valor ya formateado: «18.400,00 €». */
  text: string;
}

/**
 * Lista con barras horizontales: compara pocas categorías ordenadas (las etapas del embudo) con su cifra escrita al
 * lado, así que no necesita ejes. Es una lista de definición; las barras son decorativas porque el dato va en texto.
 *
 *   <app-bar-list [items]="stages()" />
 */
@Component({
  selector: 'app-bar-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <dl class="flex flex-col divide-y divide-border">
      @for (item of rows(); track item.id) {
        <div
          class="grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)_auto] items-center gap-x-5 py-3 max-[700px]:grid-cols-[minmax(0,1fr)_auto] max-[700px]:gap-y-2"
        >
          <dt class="truncate">
            {{ item.label }}
            @if (item.detail) {
              <span class="num text-text-2">{{ item.detail }}</span>
            }
          </dt>
          <dd
            class="h-4 bg-surface-2 max-[700px]:order-last max-[700px]:col-span-2"
            aria-hidden="true"
          >
            <span class="block h-full bg-accent" [style.width.%]="item.width"></span>
          </dd>
          <dd class="num min-w-24 text-right font-semibold">{{ item.text }}</dd>
        </div>
      }
    </dl>
  `,
})
export class BarList {
  readonly items = input.required<readonly BarListItem[]>();

  protected readonly rows = computed(() => {
    const max = Math.max(...this.items().map((item) => item.value), 0);
    return this.items().map((item) => ({
      ...item,
      width: max > 0 ? (item.value / max) * 100 : 0,
    }));
  });
}
