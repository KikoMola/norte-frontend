import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { JournalEntriesService, type JournalEntry, type ListJournalEntriesKind } from '../../api';
import { Can } from '../../core/auth/can';
import { injectFormatter } from '../../core/i18n/formatter';
import { CursorList } from '../../core/lists/cursor-list';
import { ListToolbar } from '../../core/lists/list-toolbar';
import { Badge } from '../../ui/badge/badge';
import { Button } from '../../ui/button/button';
import { DataTable, DataTableCell, type DataTableColumn } from '../../ui/data-table/data-table';
import { Icon } from '../../ui/icon/icon';
import { PageHeader } from '../../ui/page-header/page-header';
import { AccountingNav } from './accounting-nav';

/** Libro diario: los asientos que generan las facturas y los que se escriben a mano. */
@Component({
  selector: 'app-journal-page',
  imports: [
    AccountingNav,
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
    <app-page-header [heading]="'accounting.journal.title' | translate">
      <a *appCan="'accounting:edit'" appButton variant="primary" routerLink="asientos/nuevo">
        <app-icon name="lucidePlus" />{{ 'accounting.journal.new' | translate }}
      </a>
    </app-page-header>
    <app-accounting-nav />

    <app-data-table
      [columns]="columns()"
      [rows]="list.rows()"
      [rowId]="rowId"
      [status]="list.status()"
      [traceId]="list.traceId()"
      [caption]="'accounting.journal.title' | translate"
      [hasPrevious]="list.hasPrevious()"
      [hasNext]="list.hasNext()"
      [summary]="'common.pageCount' | translate: { count: list.rows().length }"
      emptyIcon="lucideBookOpen"
      [emptyTitle]="
        list.query()
          ? ('common.noResultsTitle' | translate: { q: list.query() })
          : ('accounting.journal.emptyTitle' | translate)
      "
      [emptyBody]="
        (list.query() ? 'common.noResultsBody' : 'accounting.journal.emptyBody') | translate
      "
      (next)="list.next()"
      (previous)="list.previous()"
      (retry)="list.reload()"
    >
      <app-list-toolbar
        tableToolbar
        [list]="list"
        [search]="'accounting.journal.search' | translate"
        [filters]="filters"
        filterKeys="accounting.journal.filter."
      />
      <ng-template appCell="number" let-entry>
        <a class="num entity whitespace-nowrap" [routerLink]="['asientos', entry.id]">{{
          entry.number
        }}</a>
      </ng-template>
      <ng-template appCell="description" let-entry>
        <span class="flex flex-wrap items-center gap-x-2 gap-y-1 wrap-anywhere">
          {{ entry.description }}
          @if (entry.reversedBy) {
            <app-badge>{{ 'accounting.entry.reversed' | translate }}</app-badge>
          }
        </span>
      </ng-template>
      <ng-template appCell="kind" let-entry>
        {{ 'accounting.kinds.' + entry.kind | translate }}
      </ng-template>
    </app-data-table>
  `,
})
export class JournalPage {
  private readonly api = inject(JournalEntriesService);
  private readonly format = injectFormatter();
  protected readonly filters = ['all', 'automatic', 'manual'] as const;
  protected readonly rowId = (entry: JournalEntry) => entry.id;

  protected readonly list = new CursorList<JournalEntry, ListJournalEntriesKind>(
    'all',
    ({ q, status, cursor, limit }) =>
      this.api.listJournalEntries({ q, kind: status, cursor, limit }),
  );

  protected readonly columns = computed<DataTableColumn<JournalEntry>[]>(() => [
    { id: 'number', header: 'accounting.journal.number', value: (entry) => entry.number },
    {
      id: 'date',
      header: 'accounting.journal.date',
      value: (entry) => this.format.date(entry.date),
      numeric: true,
      secondary: true,
    },
    {
      id: 'description',
      header: 'accounting.journal.description',
      value: (entry) => entry.description,
      secondary: true,
    },
    {
      id: 'kind',
      header: 'accounting.journal.kind',
      value: (entry) => entry.kind,
      secondary: true,
    },
    {
      id: 'total',
      header: 'accounting.journal.total',
      value: (entry) => this.format.money(entry.total),
      numeric: true,
    },
  ]);
}
