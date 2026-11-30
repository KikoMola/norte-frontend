import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, map, of } from 'rxjs';

import { type ListProductsStatus, type Product, ProductsService, TaxesService } from '../../api';
import { Can } from '../../core/auth/can';
import { Session } from '../../core/auth/session';
import { toProblem } from '../../core/http/http-context';
import { I18n } from '../../core/i18n/i18n';
import { formatMoney } from '../../core/i18n/format';
import { Badge } from '../../ui/badge/badge';
import { Button } from '../../ui/button/button';
import { DataTable, DataTableCell, type DataTableColumn } from '../../ui/data-table/data-table';
import { Icon } from '../../ui/icon/icon';
import { PageHeader } from '../../ui/page-header/page-header';
import { Panel } from '../../ui/panel/panel';
import { Search } from '../../ui/search/search';
import { Select, type SelectOption } from '../../ui/select/select';

const PAGE_SIZE = 25;
const SEARCH_DEBOUNCE_MS = 300;

/**
 * Catálogo de productos y servicios (paso 1.11): referencia, nombre, unidad, precio sin impuestos e IVA. Búsqueda por
 * nombre o referencia, filtro de archivados y paginación por cursor, como el listado de empresas.
 */
@Component({
  selector: 'app-product-list-page',
  imports: [
    Badge,
    Button,
    Can,
    DataTable,
    DataTableCell,
    Icon,
    PageHeader,
    Panel,
    RouterLink,
    Search,
    Select,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-page-header
      [heading]="'products.list.title' | translate"
      [breadcrumb]="'products.list.breadcrumb' | translate"
    >
      <a *appCan="'product:edit'" appButton variant="primary" routerLink="nuevo">
        <app-icon name="lucidePlus" />{{ 'products.list.new' | translate }}
      </a>
    </app-page-header>

    <app-panel flush>
      <app-data-table
        [columns]="columns()"
        [rows]="rows()"
        [rowId]="rowId"
        [status]="status()"
        [traceId]="traceId()"
        [caption]="'products.list.caption' | translate"
        [hasPrevious]="cursors().length > 1"
        [hasNext]="!!nextCursor()"
        [summary]="'products.list.pageCount' | translate: { count: rows().length }"
        emptyIcon="lucidePackage"
        [emptyTitle]="
          query()
            ? ('products.list.noResultsTitle' | translate: { q: query() })
            : ('products.list.emptyTitle' | translate)
        "
        [emptyBody]="
          (query() ? 'products.list.noResultsBody' : 'products.list.emptyBody') | translate
        "
        (next)="goNext()"
        (previous)="goPrevious()"
        (retry)="products.reload()"
      >
        <div
          tableToolbar
          class="flex flex-wrap items-center gap-2 border-b border-border px-5 py-3"
        >
          <app-search
            class="max-w-[360px] flex-[1_1_240px]"
            [(value)]="searchText"
            [placeholder]="'products.list.search' | translate"
            [label]="'products.list.searchLabel' | translate"
          />
          <app-select
            class="w-48"
            [attr.aria-label]="'products.list.statusLabel' | translate"
            [options]="statusOptions()"
            [value]="statusFilter()"
            (valueChange)="statusFilter.set($any($event))"
          />
        </div>

        <ng-template appCell="name" let-product>
          <span class="flex flex-wrap items-center gap-2">
            <a class="font-medium text-text" [routerLink]="product.id">{{ product.name }}</a>
            @if (product.archived) {
              <app-badge [dot]="false">{{ 'products.list.archived' | translate }}</app-badge>
            }
          </span>
        </ng-template>

        @if (!query() && session.can('product:edit')) {
          <a tableEmpty appButton variant="primary" size="sm" routerLink="nuevo">
            <app-icon name="lucidePlus" />{{ 'products.list.new' | translate }}
          </a>
        }
      </app-data-table>
    </app-panel>
  `,
})
export class ProductListPage {
  protected readonly session = inject(Session);
  private readonly api = inject(ProductsService);
  private readonly i18n = inject(I18n);
  private readonly translate = inject(TranslateService);
  /** Emite cuando llegan las traducciones del catálogo (se cargan con la ruta) y en cada cambio de idioma. */
  private readonly language = toSignal(this.translate.stream('products.list.title'));

  protected readonly searchText = signal('');
  protected readonly query = signal('');
  protected readonly statusFilter = signal<ListProductsStatus>('active');
  /** Pila de cursores: el último es el de la página actual (null = primera página). */
  protected readonly cursors = signal<(string | null)[]>([null]);

  protected readonly products = rxResource({
    params: () => ({
      q: this.query(),
      status: this.statusFilter(),
      cursor: this.cursors().at(-1) ?? undefined,
    }),
    stream: ({ params }) =>
      this.api.listProducts({
        q: params.q || undefined,
        status: params.status,
        cursor: params.cursor,
        limit: PAGE_SIZE,
      }),
  });

  /** Nombre de cada tipo de IVA para la columna; si no se pueden leer, la columna queda vacía. */
  private readonly vatNames = toSignal(
    inject(TaxesService)
      .listTaxTypes()
      .pipe(
        map((list) => new Map(list.items.map((type) => [type.id, type.name]))),
        catchError(() => of(new Map<string, string>())),
      ),
    { initialValue: new Map<string, string>() },
  );

  protected readonly rows = computed(() =>
    this.products.hasValue() ? this.products.value().items : [],
  );
  protected readonly nextCursor = computed(() =>
    this.products.hasValue() ? (this.products.value().pageInfo.nextCursor ?? null) : null,
  );
  protected readonly status = computed(() =>
    this.products.isLoading() ? 'loading' : this.products.error() ? 'error' : 'ready',
  );
  protected readonly traceId = computed(() => toProblem(this.products.error())?.traceId);
  protected readonly rowId = (product: Product) => product.id;

  protected readonly statusOptions = computed<SelectOption<ListProductsStatus>[]>(() => {
    this.language();
    return (['active', 'archived', 'all'] as const).map((value) => ({
      value,
      label: this.translate.instant(`products.list.status.${value}`) as string,
    }));
  });

  protected readonly columns = computed<DataTableColumn<Product>[]>(() => {
    this.language();
    const language = this.i18n.current();
    const vatNames = this.vatNames();
    return [
      { id: 'reference', header: 'products.list.columns.reference', value: (p) => p.reference },
      { id: 'name', header: 'products.list.columns.name', value: (p) => p.name },
      {
        id: 'unit',
        header: 'products.list.columns.unit',
        value: (p) => this.translate.instant(`products.units.${p.unit}`) as string,
      },
      {
        id: 'unitPrice',
        header: 'products.list.columns.unitPrice',
        value: (p) => formatMoney(p.unitPrice, language),
        numeric: true,
      },
      { id: 'vat', header: 'products.list.columns.vat', value: (p) => vatNames.get(p.taxTypeId) },
    ];
  });

  constructor() {
    effect((onCleanup) => {
      const text = this.searchText().trim();
      const timer = setTimeout(() => this.query.set(text), SEARCH_DEBOUNCE_MS);
      onCleanup(() => clearTimeout(timer));
    });
    // Un cursor solo vale para la búsqueda y el filtro con los que se obtuvo: al cambiarlos, primera página.
    effect(() => {
      this.query();
      this.statusFilter();
      this.cursors.set([null]);
    });
  }

  protected goNext(): void {
    const next = this.nextCursor();
    if (next) {
      this.cursors.update((cursors) => [...cursors, next]);
    }
  }

  protected goPrevious(): void {
    this.cursors.update((cursors) => (cursors.length > 1 ? cursors.slice(0, -1) : cursors));
  }
}
