import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { type ListQuotesStatus, type QuoteSummary, QuotesService } from '../../api';
import { Can } from '../../core/auth/can';
import { injectFormatter } from '../../core/i18n/formatter';
import { CursorList } from '../../core/lists/cursor-list';
import { ListToolbar } from '../../core/lists/list-toolbar';
import { Badge } from '../../ui/badge/badge';
import { Button } from '../../ui/button/button';
import { DataTable, DataTableCell, type DataTableColumn } from '../../ui/data-table/data-table';
import { Icon } from '../../ui/icon/icon';
import { PageHeader } from '../../ui/page-header/page-header';
import { QUOTE_TONES, quoteState } from './sales-format';

/** Presupuestos: los abiertos primero, que son los que esperan algo. */
@Component({
  selector: 'app-quote-list-page',
  imports: [
    Badge,
    Button,
    Can,
    DataTable,
    DataTableCell,
    Icon,
    ListToolbar,
    PageHeader,
    RouterLink,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-page-header [heading]="'sales.quotes.title' | translate">
      <a *appCan="'quote:edit'" appButton variant="primary" routerLink="nuevo">
        <app-icon name="lucidePlus" />{{ 'sales.quotes.new' | translate }}
      </a>
    </app-page-header>

    <app-data-table
      [columns]="columns()"
      [rows]="list.rows()"
      [rowId]="rowId"
      [status]="list.status()"
      [traceId]="list.traceId()"
      [caption]="'sales.quotes.title' | translate"
      [hasPrevious]="list.hasPrevious()"
      [hasNext]="list.hasNext()"
      [summary]="'common.pageCount' | translate: { count: list.rows().length }"
      emptyIcon="lucideFileText"
      [emptyTitle]="
        list.query()
          ? ('common.noResultsTitle' | translate: { q: list.query() })
          : ('sales.quotes.emptyTitle' | translate)
      "
      [emptyBody]="(list.query() ? 'common.noResultsBody' : 'sales.quotes.emptyBody') | translate"
      (next)="list.next()"
      (previous)="list.previous()"
      (retry)="list.reload()"
    >
      <app-list-toolbar
        tableToolbar
        [list]="list"
        [search]="'sales.search' | translate"
        [filters]="filters"
        filterKeys="sales.quotes.filter."
      />
      <ng-template appCell="number" let-quote>
        <a class="num entity whitespace-nowrap" [routerLink]="quote.id">{{ quote.number }}</a>
      </ng-template>
      <ng-template appCell="state" let-quote>
        @let state = stateOf(quote);
        <app-badge [tone]="tones[state]">{{ 'sales.quotes.state.' + state | translate }}</app-badge>
      </ng-template>
    </app-data-table>
  `,
})
export class QuoteListPage {
  private readonly api = inject(QuotesService);
  private readonly format = injectFormatter();
  protected readonly tones = QUOTE_TONES;
  protected readonly stateOf = quoteState;
  protected readonly filters = ['open', 'accepted', 'rejected', 'all'] as const;
  protected readonly rowId = (quote: QuoteSummary) => quote.id;

  protected readonly list = new CursorList<QuoteSummary, ListQuotesStatus>('open', (params) =>
    this.api.listQuotes(params),
  );

  protected readonly columns = computed<DataTableColumn<QuoteSummary>[]>(() => [
    { id: 'number', header: 'sales.columns.number', value: (q) => q.number },
    {
      id: 'issueDate',
      header: 'sales.columns.date',
      value: (q) => this.format.date(q.issueDate),
      numeric: true,
      secondary: true,
    },
    {
      id: 'customer',
      header: 'sales.columns.customer',
      value: (q) => q.customer.name,
      secondary: true,
    },
    {
      id: 'validUntil',
      header: 'sales.columns.validUntil',
      value: (q) => this.format.date(q.validUntil),
      numeric: true,
      secondary: true,
      labelled: true,
    },
    {
      id: 'total',
      header: 'sales.columns.total',
      value: (q) => this.format.money(q.total),
      numeric: true,
    },
    { id: 'state', header: 'sales.columns.state', value: (q) => quoteState(q) },
  ]);
}
