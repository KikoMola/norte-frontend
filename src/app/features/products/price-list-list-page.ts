import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { type PriceListSummary, PriceListsService } from '../../api';
import { Can } from '../../core/auth/can';
import { toProblem } from '../../core/http/http-context';
import { injectFormatter } from '../../core/i18n/formatter';
import { Button } from '../../ui/button/button';
import { DataTable, DataTableCell, type DataTableColumn } from '../../ui/data-table/data-table';
import { Icon } from '../../ui/icon/icon';
import { PageHeader } from '../../ui/page-header/page-header';
import { CatalogNav } from './catalog-nav';

/** Tarifas: precios y descuentos propios de un grupo de clientes. */
@Component({
  selector: 'app-price-list-list-page',
  imports: [
    Button,
    Can,
    CatalogNav,
    DataTable,
    DataTableCell,
    Icon,
    PageHeader,
    RouterLink,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-page-header [heading]="'products.priceLists.title' | translate">
      <a *appCan="'product:edit'" appButton variant="primary" routerLink="nueva">
        <app-icon name="lucidePlus" />{{ 'products.priceLists.new' | translate }}
      </a>
    </app-page-header>
    <app-catalog-nav />

    <app-data-table
      [columns]="columns()"
      [rows]="rows()"
      [rowId]="rowId"
      [status]="status()"
      [traceId]="traceId()"
      [caption]="'products.priceLists.title' | translate"
      [paginated]="false"
      emptyIcon="lucidePackage"
      [emptyTitle]="'products.priceLists.emptyTitle' | translate"
      [emptyBody]="'products.priceLists.emptyBody' | translate"
      (retry)="lists.reload()"
    >
      <ng-template appCell="name" let-list>
        <a class="entity" [routerLink]="list.id">{{ list.name }}</a>
      </ng-template>
    </app-data-table>
  `,
})
export class PriceListListPage {
  private readonly api = inject(PriceListsService);
  private readonly format = injectFormatter();

  protected readonly lists = rxResource({ stream: () => this.api.listPriceLists() });
  protected readonly rows = computed(() => (this.lists.hasValue() ? this.lists.value().items : []));
  protected readonly status = computed(() =>
    this.lists.isLoading() ? 'loading' : this.lists.error() ? 'error' : 'ready',
  );
  protected readonly traceId = computed(() => toProblem(this.lists.error())?.traceId);
  protected readonly rowId = (list: PriceListSummary) => list.id;

  protected readonly columns = computed<DataTableColumn<PriceListSummary>[]>(() => [
    { id: 'name', header: 'products.priceLists.name', value: (list) => list.name },
    {
      id: 'discount',
      header: 'products.priceLists.discount',
      value: (list) => (list.discount ? this.format.percent(list.discount) : '—'),
      numeric: true,
    },
    {
      id: 'rules',
      header: 'products.priceLists.rules',
      value: (list) => String(list.ruleCount),
      numeric: true,
      secondary: true,
      labelled: true,
    },
    {
      id: 'customers',
      header: 'products.priceLists.customers',
      value: (list) => String(list.customerCount),
      numeric: true,
      secondary: true,
      labelled: true,
    },
  ]);
}
