import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { type DeliveryNoteSummary, DeliveryNotesService } from '../../api';
import { injectFormatter } from '../../core/i18n/formatter';
import { CursorList } from '../../core/lists/cursor-list';
import { ListToolbar } from '../../core/lists/list-toolbar';
import { Badge } from '../../ui/badge/badge';
import { DataTable, DataTableCell, type DataTableColumn } from '../../ui/data-table/data-table';
import { PageHeader } from '../../ui/page-header/page-header';

/** Albaranes de venta. Se crean al entregar un pedido, así que aquí no se dan de alta. */
@Component({
  selector: 'app-delivery-note-list-page',
  imports: [Badge, DataTable, DataTableCell, ListToolbar, PageHeader, RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-page-header [heading]="'sales.deliveryNotes.title' | translate" />

    <app-data-table
      [columns]="columns()"
      [rows]="list.rows()"
      [rowId]="rowId"
      [status]="list.status()"
      [traceId]="list.traceId()"
      [caption]="'sales.deliveryNotes.title' | translate"
      [hasPrevious]="list.hasPrevious()"
      [hasNext]="list.hasNext()"
      [summary]="'common.pageCount' | translate: { count: list.rows().length }"
      emptyIcon="lucideTruck"
      [emptyTitle]="
        list.query()
          ? ('common.noResultsTitle' | translate: { q: list.query() })
          : ('sales.deliveryNotes.emptyTitle' | translate)
      "
      [emptyBody]="
        (list.query() ? 'common.noResultsBody' : 'sales.deliveryNotes.emptyBody') | translate
      "
      (next)="list.next()"
      (previous)="list.previous()"
      (retry)="list.reload()"
    >
      <app-list-toolbar tableToolbar [list]="list" [search]="'sales.search' | translate" />
      <ng-template appCell="number" let-note>
        <a class="num entity whitespace-nowrap" [routerLink]="note.id">{{ note.number }}</a>
      </ng-template>
      <ng-template appCell="state" let-note>
        <app-badge [tone]="note.status === 'voided' ? 'neutral' : 'ok'">{{
          'sales.deliveryNotes.state.' + note.status | translate
        }}</app-badge>
      </ng-template>
      <ng-template appCell="order" let-note>
        <a class="num entity" [routerLink]="['/pedidos', note.salesOrder.id]">{{
          note.salesOrder.number
        }}</a>
      </ng-template>
    </app-data-table>
  `,
})
export class DeliveryNoteListPage {
  private readonly api = inject(DeliveryNotesService);
  private readonly format = injectFormatter();
  protected readonly rowId = (note: DeliveryNoteSummary) => note.id;

  protected readonly list = new CursorList<DeliveryNoteSummary>('all', ({ q, cursor, limit }) =>
    this.api.listDeliveryNotes({ q, cursor, limit }),
  );

  protected readonly columns = computed<DataTableColumn<DeliveryNoteSummary>[]>(() => [
    { id: 'number', header: 'sales.columns.number', value: (n) => n.number },
    {
      id: 'deliveredOn',
      header: 'sales.columns.date',
      value: (n) => this.format.date(n.deliveredOn),
      numeric: true,
      secondary: true,
    },
    {
      id: 'customer',
      header: 'sales.columns.customer',
      value: (n) => n.customer.name,
      secondary: true,
    },
    { id: 'order', header: 'sales.columns.order', value: (n) => n.salesOrder.number },
    { id: 'state', header: 'sales.columns.state', value: (n) => n.status },
  ]);
}
