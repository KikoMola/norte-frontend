import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { type DirectDebitBatchSummary, DirectDebitsService } from '../../api';
import { Can } from '../../core/auth/can';
import { injectFormatter } from '../../core/i18n/formatter';
import { CursorList } from '../../core/lists/cursor-list';
import { Badge } from '../../ui/badge/badge';
import { Button } from '../../ui/button/button';
import { DataTable, DataTableCell, type DataTableColumn } from '../../ui/data-table/data-table';
import { Icon } from '../../ui/icon/icon';
import { PageHeader } from '../../ui/page-header/page-header';
import { TreasuryNav } from './treasury-nav';

/** Remesas de recibos domiciliados. */
@Component({
  selector: 'app-batch-list-page',
  imports: [
    Badge,
    Button,
    Can,
    DataTable,
    DataTableCell,
    Icon,
    PageHeader,
    RouterLink,
    TranslatePipe,
    TreasuryNav,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-page-header [heading]="'treasury.batches.title' | translate">
      <a *appCan="'treasury:edit'" appButton variant="primary" routerLink="nueva">
        <app-icon name="lucidePlus" />{{ 'treasury.batches.new' | translate }}
      </a>
    </app-page-header>
    <app-treasury-nav />

    <app-data-table
      [columns]="columns()"
      [rows]="list.rows()"
      [rowId]="rowId"
      [status]="list.status()"
      [traceId]="list.traceId()"
      [caption]="'treasury.batches.title' | translate"
      [hasPrevious]="list.hasPrevious()"
      [hasNext]="list.hasNext()"
      [summary]="'common.pageCount' | translate: { count: list.rows().length }"
      emptyIcon="lucideLandmark"
      [emptyTitle]="'treasury.batches.emptyTitle' | translate"
      [emptyBody]="'treasury.batches.emptyBody' | translate"
      (next)="list.next()"
      (previous)="list.previous()"
      (retry)="list.reload()"
    >
      <ng-template appCell="number" let-batch>
        <a class="num entity whitespace-nowrap" [routerLink]="batch.id">{{ batch.number }}</a>
      </ng-template>
      <ng-template appCell="state" let-batch>
        <app-badge [tone]="batch.status === 'settled' ? 'ok' : 'info'">{{
          'treasury.batches.state.' + batch.status | translate
        }}</app-badge>
      </ng-template>
    </app-data-table>
  `,
})
export class BatchListPage {
  private readonly api = inject(DirectDebitsService);
  private readonly format = injectFormatter();
  protected readonly rowId = (batch: DirectDebitBatchSummary) => batch.id;

  protected readonly list = new CursorList<DirectDebitBatchSummary>('all', ({ cursor, limit }) =>
    this.api.listDirectDebitBatches({ cursor, limit }),
  );

  protected readonly columns = computed<DataTableColumn<DirectDebitBatchSummary>[]>(() => [
    { id: 'number', header: 'treasury.batches.number', value: (batch) => batch.number },
    {
      id: 'chargeDate',
      header: 'treasury.batches.chargeDate',
      value: (batch) => this.format.date(batch.chargeDate),
      numeric: true,
      secondary: true,
    },
    {
      id: 'items',
      header: 'treasury.batches.items',
      value: (batch) => String(batch.itemCount),
      numeric: true,
      secondary: true,
      labelled: true,
    },
    {
      id: 'returned',
      header: 'treasury.batches.returned',
      value: (batch) => (batch.returnedCount ? String(batch.returnedCount) : ''),
      numeric: true,
      secondary: true,
      labelled: true,
    },
    {
      id: 'total',
      header: 'treasury.batches.total',
      value: (batch) => this.format.money(batch.total),
      numeric: true,
    },
    { id: 'state', header: 'treasury.batches.stateHeading', value: (batch) => batch.status },
  ]);
}
