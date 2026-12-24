import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { type ProductStock, StockService } from '../../api';
import { Detail } from '../../core/http/detail';
import { DetailState } from '../../core/http/detail-state';
import { handles } from '../../core/http/http-context';
import { injectFormatter } from '../../core/i18n/formatter';
import { type Figure, Figures } from '../../ui/figures/figures';
import { PageHeader } from '../../ui/page-header/page-header';
import { Panel } from '../../ui/panel/panel';
import { injectQuantity } from './inventory-format';
import { MovementTable } from './movement-table';

/** Las existencias de un producto: en total, en cada almacén y cómo se ha movido. */
@Component({
  selector: 'app-product-stock-page',
  imports: [DetailState, Figures, MovementTable, PageHeader, Panel, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if (detail.value(); as found) {
      <app-page-header
        [heading]="found.stock.product.name"
        [back]="'inventory.stock.title' | translate"
        backLink="/inventario"
      >
        <p headerMeta class="num text-text-2">{{ found.stock.product.reference }}</p>
      </app-page-header>
      <app-figures [figures]="figures()" />
      <app-panel [heading]="'inventory.product.byWarehouse' | translate">
        <dl class="flex max-w-[480px] flex-col divide-y divide-border">
          @for (row of found.warehouses; track row.warehouse.id) {
            <div class="flex items-baseline justify-between gap-4 py-2.5">
              <dt>{{ row.warehouse.name }}</dt>
              <dd class="num font-semibold">
                {{ quantity(row.onHand, found.stock.product.unit) }}
              </dd>
            </div>
          } @empty {
            <p class="text-text-2">{{ 'inventory.product.nowhere' | translate }}</p>
          }
        </dl>
      </app-panel>
      <app-panel [heading]="'inventory.movements.title' | translate">
        <app-movement-table [productId]="productId()" />
      </app-panel>
    } @else {
      <app-detail-state
        [detail]="detail"
        [heading]="'inventory.stock.title' | translate"
        backLink="/inventario"
      />
    }
  `,
})
export class ProductStockPage {
  readonly productId = input.required<string>();

  private readonly api = inject(StockService);
  private readonly translate = inject(TranslateService);
  private readonly format = injectFormatter();
  protected readonly quantity = injectQuantity();

  protected readonly detail = new Detail<ProductStock>(this.productId, (id) =>
    this.api.getProductStock(id, { observe: 'response', context: handles(404) }),
  );

  protected readonly figures = computed<Figure[]>(() => {
    const stock = this.detail.value()?.stock;
    this.format.language();
    return stock
      ? (['onHand', 'reserved', 'incoming', 'available'] as const).map((key) => ({
          label: this.translate.instant(`inventory.stock.${key}`) as string,
          value: this.quantity(stock[key], stock.product.unit),
          detail: this.translate.instant(`inventory.stock.${key}Help`) as string,
          tone: key === 'available' && Number(stock.available) < 0 ? 'err' : 'neutral',
        }))
      : [];
  });
}
