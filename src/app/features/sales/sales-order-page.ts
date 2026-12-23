import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  computed,
  inject,
  input,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { map } from 'rxjs';

import { type DeliveryNote, type SalesOrder, SalesOrdersService } from '../../api';
import { Can } from '../../core/auth/can';
import { Session } from '../../core/auth/session';
import { FULFILMENT_TONES } from '../../core/documents/document-format';
import { DocumentSheet, type SheetProgress } from '../../core/documents/document-sheet';
import { FulfilDialog, type FulfilRequest } from '../../core/documents/fulfil-dialog';
import { injectConfirm } from '../../core/forms/confirm';
import { Actions } from '../../core/http/actions';
import { Detail, toLoaded } from '../../core/http/detail';
import { DetailState } from '../../core/http/detail-state';
import { handles } from '../../core/http/http-context';
import { injectFormatter } from '../../core/i18n/formatter';
import { Badge } from '../../ui/badge/badge';
import { Button } from '../../ui/button/button';
import { Description } from '../../ui/description-list/description-list';
import { Dialogs } from '../../ui/dialog/dialog';
import { Icon } from '../../ui/icon/icon';
import { Menu, MenuItem, MenuTrigger } from '../../ui/menu/menu';
import { PageHeader } from '../../ui/page-header/page-header';
import { Panel } from '../../ui/panel/panel';
import { Toasts } from '../../ui/toast/toast';
import { ORDER_TONES } from './sales-format';

/**
 * Un pedido de venta: el documento con lo entregado y facturado de cada línea y, a la derecha, sus albaranes y facturas.
 * La acción principal es lo siguiente que le toca: entregar o facturar.
 */
@Component({
  selector: 'app-sales-order-page',
  imports: [
    Badge,
    Button,
    Can,
    Description,
    DetailState,
    DocumentSheet,
    Icon,
    Menu,
    MenuItem,
    MenuTrigger,
    PageHeader,
    Panel,
    RouterLink,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if (detail.value(); as order) {
      <app-page-header
        [heading]="'sales.orders.heading' | translate: { number: order.number }"
        [back]="'sales.orders.title' | translate"
        backLink="/pedidos"
      >
        <app-badge headerBadge [tone]="tones[order.status]">{{
          'sales.orders.state.' + order.status | translate
        }}</app-badge>
        @if (order.status === 'confirmed') {
          <ng-container *appCan="'sales-order:edit'">
            @if (untouched()) {
              <a appButton routerLink="editar">
                <app-icon name="lucidePencil" />{{ 'common.edit' | translate }}
              </a>
            }
            @if (order.invoiceable && session.can('invoice:edit')) {
              <button
                appButton
                type="button"
                [variant]="pending().length ? 'secondary' : 'primary'"
                [loading]="actions.busy() === 'invoice'"
                (click)="invoice(order)"
              >
                <app-icon name="lucideReceipt" />{{ 'sales.orders.invoice' | translate }}
              </button>
            }
            @if (pending().length) {
              <button appButton type="button" variant="primary" (click)="deliver(order)">
                <app-icon name="lucideTruck" />{{ 'sales.orders.deliver' | translate }}
              </button>
            }
            @if (untouched()) {
              <button
                appButton
                type="button"
                variant="ghost"
                iconOnly
                [appMenuTrigger]="more"
                [attr.aria-label]="'common.more' | translate"
              >
                <app-icon name="lucideEllipsis" />
              </button>
              <ng-template #more>
                <app-menu>
                  <button appMenuItem type="button" (click)="cancel(order)">
                    <app-icon name="lucideX" />{{ 'sales.orders.cancel' | translate }}
                  </button>
                </app-menu>
              </ng-template>
            }
          </ng-container>
        }
      </app-page-header>

      <div
        class="grid grid-cols-[minmax(0,1fr)_320px] items-start gap-x-12 gap-y-10 max-[1160px]:grid-cols-1"
      >
        <app-document-sheet
          [partyLabel]="'sales.customer' | translate"
          [party]="order.customer"
          [lines]="order.lines"
          [progress]="progress()"
          [taxes]="order.taxes"
          [totals]="order.totals"
          [notes]="order.notes"
        >
          <div appDescription [term]="'sales.orders.orderDate' | translate" numeric>
            {{ format.date(order.orderDate) }}
          </div>
          @if (order.expectedDate) {
            <div appDescription [term]="'sales.orders.expectedDate' | translate" numeric>
              {{ format.date(order.expectedDate) }}
            </div>
          }
          @if (order.customerReference) {
            <div appDescription [term]="'sales.orders.customerReference' | translate">
              {{ order.customerReference }}
            </div>
          }
          @if (order.quote; as quote) {
            <div appDescription [term]="'sales.orders.quote' | translate" numeric>
              <a class="entity" [routerLink]="['/presupuestos', quote.id]">{{ quote.number }}</a>
            </div>
          }
        </app-document-sheet>

        <div class="flex min-w-0 flex-col gap-10">
          <app-panel [heading]="'sales.orders.delivery' | translate">
            <app-badge panelActions [tone]="fulfilmentTones[order.deliveryStatus]">{{
              'documents.fulfilment.' + order.deliveryStatus | translate
            }}</app-badge>
            @if (order.deliveryNotes.length) {
              <ul class="flex flex-col divide-y divide-border">
                @for (note of order.deliveryNotes; track note.id) {
                  <li class="flex items-baseline justify-between gap-4 py-2 first:pt-0">
                    <a class="num entity" [routerLink]="['/albaranes', note.id]">{{
                      note.number
                    }}</a>
                    <span class="num text-text-2">{{
                      note.status === 'voided'
                        ? ('sales.deliveryNotes.state.voided' | translate)
                        : format.date(note.deliveredOn)
                    }}</span>
                  </li>
                }
              </ul>
            } @else {
              <p class="text-text-2">{{ 'sales.orders.noDeliveries' | translate }}</p>
            }
          </app-panel>
          <app-panel [heading]="'sales.orders.invoicing' | translate">
            <app-badge panelActions [tone]="fulfilmentTones[order.invoicingStatus]">{{
              'documents.fulfilment.' + order.invoicingStatus | translate
            }}</app-badge>
            @if (order.invoices.length) {
              <ul class="flex flex-col divide-y divide-border">
                @for (invoice of order.invoices; track invoice.id) {
                  <li class="py-2 first:pt-0">
                    <a class="num entity" [routerLink]="['/facturas', invoice.id]">{{
                      invoice.number || ('sales.orders.draftInvoice' | translate)
                    }}</a>
                  </li>
                }
              </ul>
            } @else {
              <p class="text-text-2">
                {{
                  (order.invoiceable ? 'sales.orders.readyToInvoice' : 'sales.orders.noInvoices')
                    | translate
                }}
              </p>
            }
          </app-panel>
        </div>
      </div>
    } @else {
      <app-detail-state
        [detail]="detail"
        [heading]="'sales.orders.title' | translate"
        backLink="/pedidos"
      />
    }
  `,
})
export class SalesOrderPage {
  readonly salesOrderId = input.required<string>();

  protected readonly session = inject(Session);
  private readonly api = inject(SalesOrdersService);
  private readonly confirm = injectConfirm();
  private readonly dialogs = inject(Dialogs);
  private readonly injector = inject(Injector);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  private readonly translate = inject(TranslateService);
  protected readonly format = injectFormatter();
  protected readonly actions = new Actions<'invoice' | 'cancel'>();
  protected readonly tones = ORDER_TONES;
  protected readonly fulfilmentTones = FULFILMENT_TONES;

  protected readonly detail = new Detail<SalesOrder>(this.salesOrderId, (id) =>
    this.api.getSalesOrder(id, { observe: 'response', context: handles(404) }),
  );

  /** Líneas con algo por entregar; solo se pinta, el servidor vuelve a comprobarlo. */
  protected readonly pending = computed(() =>
    (this.detail.value()?.lines ?? [])
      .filter((line) => line.needsDelivery)
      .map((line) => ({
        id: line.id,
        description: line.description,
        unit: line.unit,
        pending: String(+(Number(line.quantity) - Number(line.deliveredQuantity)).toFixed(4)),
      }))
      .filter((line) => Number(line.pending) > 0),
  );
  /** Sin nada entregado ni facturado todavía se puede cambiar o cancelar. */
  protected readonly untouched = computed(() =>
    (this.detail.value()?.lines ?? []).every(
      (line) => !Number(line.deliveredQuantity) && !Number(line.invoicedQuantity),
    ),
  );
  protected readonly progress = computed<SheetProgress[]>(() => {
    const lines = this.detail.value()?.lines ?? [];
    this.format.language();
    return [
      {
        header: this.translate.instant('sales.orders.delivered') as string,
        values: lines.map((line) => (line.needsDelivery ? line.deliveredQuantity : null)),
      },
      {
        header: this.translate.instant('sales.orders.invoiced') as string,
        values: lines.map((line) => line.invoicedQuantity),
      },
    ];
  });

  protected deliver(order: SalesOrder): void {
    const request: FulfilRequest<DeliveryNote> = {
      kind: 'delivery',
      number: order.number,
      lines: this.pending(),
      submit: ({ receivedOn, notes, lines }, key) =>
        this.api.deliverSalesOrder(
          order.id,
          { deliveredOn: receivedOn, notes, lines },
          { 'Idempotency-Key': key },
          { context: handles(409, 422) },
        ),
    };
    this.dialogs
      .open<unknown, DeliveryNote>(FulfilDialog, request, this.injector)
      .subscribe((note) => {
        if (note) {
          this.toasts.success(
            this.translate.instant('sales.orders.deliveredToast', { number: note.number }),
          );
          this.detail.reload();
        }
      });
  }

  /** Crea el borrador de factura con lo entregado y lo abre, para revisarlo y emitirlo. */
  protected invoice(order: SalesOrder): void {
    this.actions.run(
      'invoice',
      this.api.invoiceSalesOrder(order.id, { 'Idempotency-Key': crypto.randomUUID() }),
      ({ invoiceId }) => {
        this.toasts.success(this.translate.instant('sales.orders.invoicedToast'));
        void this.router.navigate(['/facturas', invoiceId]);
      },
    );
  }

  protected cancel(order: SalesOrder): void {
    const params = { number: order.number };
    this.confirm('sales.orders.cancel', params).subscribe(() =>
      this.actions.run(
        'cancel',
        this.api
          .cancelSalesOrder(
            order.id,
            { 'If-Match': this.detail.loaded()!.etag },
            { observe: 'response' },
          )
          .pipe(map(toLoaded)),
        (cancelled) => {
          this.detail.loaded.set(cancelled);
          this.toasts.success(this.translate.instant('sales.orders.cancelled', params));
        },
      ),
    );
  }
}
