import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  computed,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import {
  type DueItem,
  DueItemsService,
  type ListDueItemsDirection,
  type ListDueItemsStatus,
} from '../../api';
import { Session } from '../../core/auth/session';
import { PaymentDialog, type PaymentRequest } from '../../core/documents/payment-dialog';
import { handles } from '../../core/http/http-context';
import { injectFormatter } from '../../core/i18n/formatter';
import { CursorList } from '../../core/lists/cursor-list';
import { ListToolbar } from '../../core/lists/list-toolbar';
import { Badge } from '../../ui/badge/badge';
import { Button } from '../../ui/button/button';
import { DataTable, DataTableCell, type DataTableColumn } from '../../ui/data-table/data-table';
import { Dialogs } from '../../ui/dialog/dialog';
import { PageHeader } from '../../ui/page-header/page-header';
import { Segmented, type SegmentedOption } from '../../ui/segmented/segmented';
import { Toasts } from '../../ui/toast/toast';
import { DUE_TONES, dueState, invoiceRoute } from './treasury-format';
import { TreasuryNav } from './treasury-nav';

/** Lo que falta por cobrar y por pagar, del más antiguo al más nuevo; se liquida desde la propia fila. */
@Component({
  selector: 'app-due-item-list-page',
  imports: [
    Badge,
    Button,
    DataTable,
    DataTableCell,
    ListToolbar,
    PageHeader,
    RouterLink,
    Segmented,
    TranslatePipe,
    TreasuryNav,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-page-header [heading]="'treasury.dueItems.title' | translate" />
    <app-treasury-nav />

    <app-data-table
      [columns]="columns()"
      [rows]="list.rows()"
      [rowId]="rowId"
      [status]="list.status()"
      [traceId]="list.traceId()"
      [caption]="'treasury.dueItems.title' | translate"
      [hasPrevious]="list.hasPrevious()"
      [hasNext]="list.hasNext()"
      [summary]="'common.pageCount' | translate: { count: list.rows().length }"
      emptyIcon="lucideLandmark"
      [emptyTitle]="
        list.query()
          ? ('common.noResultsTitle' | translate: { q: list.query() })
          : ('treasury.dueItems.emptyTitle' | translate)
      "
      [emptyBody]="
        (list.query() ? 'common.noResultsBody' : 'treasury.dueItems.emptyBody') | translate
      "
      (next)="list.next()"
      (previous)="list.previous()"
      (retry)="list.reload()"
    >
      <app-list-toolbar
        tableToolbar
        [list]="list"
        [search]="'treasury.dueItems.search' | translate"
        [filters]="filters"
        filterKeys="treasury.dueItems.filter."
      >
        <app-segmented
          [label]="'treasury.dueItems.direction' | translate"
          [options]="directions()"
          [(value)]="direction"
        />
      </app-list-toolbar>
      <ng-template appCell="invoice" let-item>
        <a class="num entity whitespace-nowrap" [routerLink]="routeOf(item)">{{
          item.invoice.number
        }}</a>
      </ng-template>
      <ng-template appCell="state" let-item>
        @let state = stateOf(item);
        <app-badge [tone]="toneOf(item)">{{
          'treasury.dueItems.state.' + state | translate
        }}</app-badge>
      </ng-template>
      <ng-template appCell="action" let-item>
        @if (canEdit && !item.batch && +item.outstanding.amount > 0) {
          <button
            appButton
            size="sm"
            type="button"
            [attr.aria-label]="
              'treasury.dueItems.settleOf.' + item.direction
                | translate: { number: item.invoice.number }
            "
            (click)="settle(item)"
          >
            {{ 'treasury.dueItems.settle.' + item.direction | translate }}
          </button>
        }
      </ng-template>
    </app-data-table>
  `,
})
export class DueItemListPage {
  private readonly api = inject(DueItemsService);
  private readonly dialogs = inject(Dialogs);
  private readonly injector = inject(Injector);
  private readonly toasts = inject(Toasts);
  private readonly translate = inject(TranslateService);
  private readonly format = injectFormatter();
  private readonly language = toSignal(this.translate.stream('treasury.dueItems.title'));
  protected readonly canEdit = inject(Session).can('treasury:edit');
  protected readonly filters = ['open', 'overdue', 'settled'] as const;
  protected readonly rowId = (item: DueItem) => item.id;
  protected readonly stateOf = dueState;
  protected readonly toneOf = (item: DueItem) => DUE_TONES[dueState(item)];
  protected readonly routeOf = invoiceRoute;

  protected readonly direction = signal<ListDueItemsDirection>('all');
  protected readonly directions = computed<SegmentedOption<ListDueItemsDirection>[]>(() => {
    this.language();
    return (['all', 'receivable', 'payable'] as const).map((value) => ({
      value,
      label: this.translate.instant(`treasury.dueItems.directions.${value}`) as string,
    }));
  });

  protected readonly list = new CursorList<DueItem, ListDueItemsStatus>(
    'open',
    (params) => this.api.listDueItems({ ...params, direction: this.direction() }),
    this.direction,
  );

  protected readonly columns = computed<DataTableColumn<DueItem>[]>(() => [
    { id: 'invoice', header: 'treasury.dueItems.invoice', value: (item) => item.invoice.number },
    {
      id: 'dueDate',
      header: 'treasury.dueItems.dueDate',
      value: (item) => this.format.date(item.dueDate),
      numeric: true,
      secondary: true,
      labelled: true,
    },
    {
      id: 'party',
      header: 'treasury.dueItems.party',
      value: (item) => item.party.name,
      secondary: true,
    },
    {
      id: 'means',
      header: 'treasury.dueItems.means',
      value: (item) => {
        this.language();
        return this.translate.instant(`treasury.means.${item.means}`) as string;
      },
      secondary: true,
    },
    {
      id: 'outstanding',
      header: 'treasury.dueItems.outstanding',
      // Con signo: lo que sale de la cuenta, en negativo.
      value: (item) =>
        this.format.money(
          item.direction === 'payable' && Number(item.outstanding.amount)
            ? { ...item.outstanding, amount: `-${item.outstanding.amount}` }
            : item.outstanding,
        ),
      numeric: true,
    },
    { id: 'state', header: 'treasury.dueItems.stateHeading', value: dueState, secondary: true },
    ...(this.canEdit
      ? [{ id: 'action', header: 'treasury.dueItems.action', value: () => '', numeric: true }]
      : []),
  ]);

  protected settle(item: DueItem): void {
    const request: PaymentRequest<DueItem> = {
      direction: item.direction,
      outstanding: item.outstanding,
      submit: (input, key) =>
        this.api.settleDueItem(
          item.id,
          input,
          { 'Idempotency-Key': key },
          { context: handles(409, 422) },
        ),
    };
    this.dialogs
      .open<unknown, DueItem>(PaymentDialog, request, this.injector)
      .subscribe((settled) => {
        if (settled) {
          this.list.reload();
          this.toasts.success(
            this.translate.instant(`treasury.dueItems.settled.${item.direction}`, {
              number: item.invoice.number,
            }),
          );
        }
      });
  }
}
