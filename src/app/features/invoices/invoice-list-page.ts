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

import { type InvoiceSummary, InvoicesService, type ListInvoicesStatus } from '../../api';
import { Can } from '../../core/auth/can';
import { Session } from '../../core/auth/session';
import { toProblem } from '../../core/http/http-context';
import { I18n } from '../../core/i18n/i18n';
import { formatDate, formatMoney } from '../../core/i18n/format';
import { Badge } from '../../ui/badge/badge';
import { Button } from '../../ui/button/button';
import { DataTable, DataTableCell, type DataTableColumn } from '../../ui/data-table/data-table';
import { Icon } from '../../ui/icon/icon';
import { PageHeader } from '../../ui/page-header/page-header';
import { Panel } from '../../ui/panel/panel';
import { Search } from '../../ui/search/search';
import { Select, type SelectOption } from '../../ui/select/select';
import { STATE_TONES, invoiceState } from './invoice-format';

const PAGE_SIZE = 25;
const SEARCH_DEBOUNCE_MS = 300;

/**
 * Listado de facturas (paso 1.19), como en el lienzo: número, fecha, cliente, total, pendiente y estado. Búsqueda por
 * número o cliente, filtro de borradores o emitidas y paginación por cursor.
 */
@Component({
  selector: 'app-invoice-list-page',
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
      [heading]="'invoices.list.title' | translate"
      [breadcrumb]="'invoices.list.breadcrumb' | translate"
    >
      <a *appCan="'invoice:edit'" appButton variant="primary" routerLink="nueva">
        <app-icon name="lucidePlus" />{{ 'invoices.list.new' | translate }}
      </a>
    </app-page-header>

    <app-panel flush>
      <app-data-table
        [columns]="columns()"
        [rows]="rows()"
        [rowId]="rowId"
        [status]="status()"
        [traceId]="traceId()"
        [caption]="'invoices.list.caption' | translate"
        [hasPrevious]="cursors().length > 1"
        [hasNext]="!!nextCursor()"
        [summary]="'invoices.list.pageCount' | translate: { count: rows().length }"
        emptyIcon="lucideReceipt"
        [emptyTitle]="
          query()
            ? ('invoices.list.noResultsTitle' | translate: { q: query() })
            : ('invoices.list.emptyTitle' | translate)
        "
        [emptyBody]="
          (query() ? 'invoices.list.noResultsBody' : 'invoices.list.emptyBody') | translate
        "
        (next)="goNext()"
        (previous)="goPrevious()"
        (retry)="invoices.reload()"
      >
        <div
          tableToolbar
          class="flex flex-wrap items-center gap-2 border-b border-border px-5 py-3"
        >
          <app-search
            class="max-w-[360px] flex-[1_1_240px]"
            [(value)]="searchText"
            [placeholder]="'invoices.list.search' | translate"
            [label]="'invoices.list.searchLabel' | translate"
          />
          <app-select
            class="w-44"
            [attr.aria-label]="'invoices.list.statusLabel' | translate"
            [options]="statusOptions()"
            [value]="statusFilter()"
            (valueChange)="statusFilter.set($any($event))"
          />
        </div>

        <ng-template appCell="number" let-invoice>
          <a class="num font-medium text-text" [routerLink]="invoice.id">{{
            invoice.number ?? ('invoices.list.draft' | translate)
          }}</a>
        </ng-template>
        <ng-template appCell="state" let-invoice>
          @let state = stateOf(invoice);
          <app-badge [tone]="tones[state]">{{ 'invoices.state.' + state | translate }}</app-badge>
        </ng-template>

        @if (!query() && session.can('invoice:edit')) {
          <a tableEmpty appButton variant="primary" size="sm" routerLink="nueva">
            <app-icon name="lucidePlus" />{{ 'invoices.list.new' | translate }}
          </a>
        }
      </app-data-table>
    </app-panel>
  `,
})
export class InvoiceListPage {
  protected readonly session = inject(Session);
  private readonly api = inject(InvoicesService);
  private readonly i18n = inject(I18n);
  private readonly translate = inject(TranslateService);
  /** Emite cuando llegan las traducciones de facturas (se cargan con la ruta) y en cada cambio de idioma. */
  private readonly language = toSignal(this.translate.stream('invoices.list.title'));
  protected readonly tones = STATE_TONES;
  protected readonly stateOf = invoiceState;

  protected readonly searchText = signal('');
  protected readonly query = signal('');
  protected readonly statusFilter = signal<ListInvoicesStatus>('all');
  protected readonly cursors = signal<(string | null)[]>([null]);

  protected readonly invoices = rxResource({
    params: () => ({
      q: this.query(),
      status: this.statusFilter(),
      cursor: this.cursors().at(-1) ?? undefined,
    }),
    stream: ({ params }) =>
      this.api.listInvoices({
        q: params.q || undefined,
        status: params.status,
        cursor: params.cursor,
        limit: PAGE_SIZE,
      }),
  });

  protected readonly rows = computed(() =>
    this.invoices.hasValue() ? this.invoices.value().items : [],
  );
  protected readonly nextCursor = computed(() =>
    this.invoices.hasValue() ? (this.invoices.value().pageInfo.nextCursor ?? null) : null,
  );
  protected readonly status = computed(() =>
    this.invoices.isLoading() ? 'loading' : this.invoices.error() ? 'error' : 'ready',
  );
  protected readonly traceId = computed(() => toProblem(this.invoices.error())?.traceId);
  protected readonly rowId = (invoice: InvoiceSummary) => invoice.id;

  protected readonly statusOptions = computed<SelectOption<ListInvoicesStatus>[]>(() => {
    this.language();
    return (['all', 'draft', 'issued'] as const).map((value) => ({
      value,
      label: this.translate.instant(`invoices.list.status.${value}`) as string,
    }));
  });

  protected readonly columns = computed<DataTableColumn<InvoiceSummary>[]>(() => {
    this.language();
    const language = this.i18n.current();
    return [
      { id: 'number', header: 'invoices.list.columns.number', value: (i) => i.number ?? '' },
      {
        id: 'issueDate',
        header: 'invoices.list.columns.date',
        value: (i) => formatDate(i.issueDate, language),
        numeric: true,
      },
      { id: 'customer', header: 'invoices.list.columns.customer', value: (i) => i.customer.name },
      {
        id: 'total',
        header: 'invoices.list.columns.total',
        value: (i) => formatMoney(i.total, language),
        numeric: true,
      },
      {
        id: 'outstanding',
        header: 'invoices.list.columns.outstanding',
        value: (i) => (i.status === 'issued' ? formatMoney(i.outstanding, language) : ''),
        numeric: true,
      },
      { id: 'state', header: 'invoices.list.columns.state', value: (i) => invoiceState(i) },
    ];
  });

  constructor() {
    effect((onCleanup) => {
      const text = this.searchText().trim();
      const timer = setTimeout(() => this.query.set(text), SEARCH_DEBOUNCE_MS);
      onCleanup(() => clearTimeout(timer));
    });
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
