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

import { type GoodsReceipt, type PurchaseOrder, PurchaseOrdersService } from '../../api';
import { Can } from '../../core/auth/can';
import { FULFILMENT_TONES } from '../../core/documents/document-format';
import { DocumentSheet, type SheetProgress } from '../../core/documents/document-sheet';
import { FulfilDialog, type FulfilRequest } from '../../core/documents/fulfil-dialog';
import { SendDialog, type SendRequest } from '../../core/documents/send-dialog';
import { injectConfirm } from '../../core/forms/confirm';
import { Actions } from '../../core/http/actions';
import { Detail, type Loaded, toLoaded } from '../../core/http/detail';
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
import { ORDER_TONES } from './purchasing-format';

/**
 * Un pedido a proveedor: el documento con lo recibido de cada línea y, a la derecha, sus recepciones y facturas. La
 * acción principal es lo siguiente que le toca: enviarlo, recibirlo o registrar su factura.
 */
@Component({
  selector: 'app-purchase-order-page',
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
      @let draft = order.status === 'draft';
      @let sent = order.status === 'sent';
      <app-page-header
        [heading]="'purchasing.orders.heading' | translate: { number: order.number }"
        [back]="'purchasing.orders.title' | translate"
        backLink="/pedidos-a-proveedor"
      >
        <app-badge headerBadge [tone]="tones[order.status]">{{
          'purchasing.orders.state.' + order.status | translate
        }}</app-badge>
        <button appButton type="button" [loading]="actions.busy() === 'pdf'" (click)="pdf(order)">
          <app-icon name="lucideDownload" />{{ 'common.pdf' | translate }}
        </button>
        @if (!draft && order.status !== 'cancelled' && !order.invoices.length) {
          <a
            *appCan="'supplier-invoice:edit'"
            appButton
            [variant]="pending().length ? 'secondary' : 'primary'"
            routerLink="/facturas-recibidas/nueva"
            [queryParams]="{ pedido: order.id }"
          >
            <app-icon name="lucideFileInput" />{{ 'purchasing.orders.registerInvoice' | translate }}
          </a>
        }
        @if (draft || sent) {
          <ng-container *appCan="'purchase-order:edit'">
            @if (draft) {
              <a appButton routerLink="editar">
                <app-icon name="lucidePencil" />{{ 'common.edit' | translate }}
              </a>
              <button appButton type="button" variant="primary" (click)="send(order)">
                <app-icon name="lucideSend" />{{ 'purchasing.orders.send' | translate }}
              </button>
            } @else if (pending().length) {
              <button appButton type="button" variant="primary" (click)="receive(order)">
                <app-icon name="lucidePackageCheck" />{{ 'purchasing.orders.receive' | translate }}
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
                  @if (draft) {
                    <button appMenuItem type="button" (click)="remove(order)">
                      <app-icon name="lucideTrash2" />{{ 'purchasing.orders.delete' | translate }}
                    </button>
                  } @else {
                    <a appMenuItem routerLink="editar">
                      <app-icon name="lucidePencil" />{{ 'common.edit' | translate }}
                    </a>
                    <button appMenuItem type="button" (click)="send(order)">
                      <app-icon name="lucideSend" />{{ 'purchasing.orders.sendAgain' | translate }}
                    </button>
                    <button appMenuItem type="button" (click)="cancel(order)">
                      <app-icon name="lucideX" />{{ 'purchasing.orders.cancel' | translate }}
                    </button>
                  }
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
          [partyLabel]="'purchasing.supplier' | translate"
          [party]="order.supplier"
          [lines]="order.lines"
          [progress]="progress()"
          [taxes]="order.taxes"
          [totals]="order.totals"
          [notes]="order.notes"
        >
          <div appDescription [term]="'purchasing.orders.orderDate' | translate" numeric>
            {{ format.date(order.orderDate) }}
          </div>
          @if (order.expectedDate) {
            <div appDescription [term]="'purchasing.orders.expectedDate' | translate" numeric>
              {{ format.date(order.expectedDate) }}
            </div>
          }
          @if (order.sentAt) {
            <div appDescription [term]="'purchasing.orders.sentAt' | translate" numeric>
              {{ format.dateTime(order.sentAt) }}
              @if (order.sentTo) {
                <span class="block text-small wrap-anywhere text-text-2">{{ order.sentTo }}</span>
              }
            </div>
          }
        </app-document-sheet>

        <div class="flex min-w-0 flex-col gap-10">
          <app-panel [heading]="'purchasing.orders.receipt' | translate">
            <app-badge panelActions [tone]="fulfilmentTones[order.receiptStatus]">{{
              'documents.fulfilment.' + order.receiptStatus | translate
            }}</app-badge>
            @if (order.goodsReceipts.length) {
              <ul class="flex flex-col divide-y divide-border">
                @for (receipt of order.goodsReceipts; track receipt.id) {
                  <li class="flex items-baseline justify-between gap-4 py-2 first:pt-0">
                    <a class="num entity" [routerLink]="['/recepciones', receipt.id]">{{
                      receipt.number
                    }}</a>
                    <span class="num text-text-2">{{
                      receipt.status === 'voided'
                        ? ('purchasing.receipts.state.voided' | translate)
                        : format.date(receipt.receivedOn)
                    }}</span>
                  </li>
                }
              </ul>
            } @else {
              <p class="text-text-2">{{ 'purchasing.orders.noReceipts' | translate }}</p>
            }
          </app-panel>
          <app-panel [heading]="'purchasing.orders.invoices' | translate">
            @if (order.invoices.length) {
              <ul class="flex flex-col divide-y divide-border">
                @for (invoice of order.invoices; track invoice.id) {
                  <li class="py-2 first:pt-0">
                    <a class="num entity" [routerLink]="['/facturas-recibidas', invoice.id]">{{
                      invoice.number
                    }}</a>
                  </li>
                }
              </ul>
            } @else {
              <p class="text-text-2">{{ 'purchasing.orders.noInvoices' | translate }}</p>
            }
          </app-panel>
        </div>
      </div>
    } @else {
      <app-detail-state
        [detail]="detail"
        [heading]="'purchasing.orders.title' | translate"
        backLink="/pedidos-a-proveedor"
      />
    }
  `,
})
export class PurchaseOrderPage {
  readonly purchaseOrderId = input.required<string>();

  private readonly api = inject(PurchaseOrdersService);
  private readonly confirm = injectConfirm();
  private readonly dialogs = inject(Dialogs);
  private readonly injector = inject(Injector);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  private readonly translate = inject(TranslateService);
  protected readonly format = injectFormatter();
  protected readonly actions = new Actions<'pdf' | 'cancel' | 'delete'>();
  protected readonly tones = ORDER_TONES;
  protected readonly fulfilmentTones = FULFILMENT_TONES;

  protected readonly detail = new Detail<PurchaseOrder>(this.purchaseOrderId, (id) =>
    this.api.getPurchaseOrder(id, { observe: 'response', context: handles(404) }),
  );

  /** Líneas con algo por recibir; solo se pinta, el servidor vuelve a comprobarlo. */
  protected readonly pending = computed(() =>
    (this.detail.value()?.lines ?? [])
      .filter((line) => line.needsReceipt)
      .map((line) => ({
        id: line.id,
        description: line.description,
        unit: line.unit,
        pending: String(+(Number(line.quantity) - Number(line.receivedQuantity)).toFixed(4)),
      }))
      .filter((line) => Number(line.pending) > 0),
  );
  /** Sin nada recibido ni facturado todavía se puede cambiar o cancelar. */
  protected readonly untouched = computed(() => {
    const order = this.detail.value();
    return (
      !!order &&
      !order.invoices.length &&
      order.lines.every((line) => !Number(line.receivedQuantity))
    );
  });
  protected readonly progress = computed<SheetProgress[]>(() => {
    this.format.language();
    return [
      {
        header: this.translate.instant('purchasing.orders.received') as string,
        values: (this.detail.value()?.lines ?? []).map((line) =>
          line.needsReceipt ? line.receivedQuantity : null,
        ),
      },
    ];
  });

  protected pdf(order: PurchaseOrder): void {
    this.actions.download('pdf', this.api.getPurchaseOrderPdf(order.id));
  }

  protected send(order: PurchaseOrder): void {
    const params = { number: order.number };
    const request: SendRequest<Loaded<PurchaseOrder>> = {
      heading: this.translate.instant('purchasing.orders.sendTitle', params) as string,
      companyId: order.supplier.id,
      submit: (input, key) =>
        this.api
          .sendPurchaseOrder(
            order.id,
            input,
            { 'Idempotency-Key': key },
            { observe: 'response', context: handles(409, 422) },
          )
          .pipe(map(toLoaded)),
    };
    this.dialogs
      .open<unknown, Loaded<PurchaseOrder>>(SendDialog, request, this.injector)
      .subscribe((sent) => {
        if (sent) {
          this.detail.loaded.set(sent);
          this.toasts.success(this.translate.instant('purchasing.orders.sent', params));
        }
      });
  }

  protected receive(order: PurchaseOrder): void {
    const request: FulfilRequest<GoodsReceipt> = {
      kind: 'receipt',
      number: order.number,
      lines: this.pending(),
      submit: (input, key) =>
        this.api.receivePurchaseOrder(
          order.id,
          input,
          { 'Idempotency-Key': key },
          { context: handles(409, 422) },
        ),
    };
    this.dialogs
      .open<unknown, GoodsReceipt>(FulfilDialog, request, this.injector)
      .subscribe((receipt) => {
        if (receipt) {
          this.toasts.success(
            this.translate.instant('purchasing.orders.receivedToast', { number: receipt.number }),
          );
          this.detail.reload();
        }
      });
  }

  protected cancel(order: PurchaseOrder): void {
    const params = { number: order.number };
    this.confirm('purchasing.orders.cancel', params).subscribe(() =>
      this.actions.run(
        'cancel',
        this.api
          .cancelPurchaseOrder(
            order.id,
            { 'If-Match': this.detail.loaded()!.etag },
            { observe: 'response' },
          )
          .pipe(map(toLoaded)),
        (cancelled) => {
          this.detail.loaded.set(cancelled);
          this.toasts.success(this.translate.instant('purchasing.orders.cancelled', params));
        },
      ),
    );
  }

  protected remove(order: PurchaseOrder): void {
    const params = { number: order.number };
    this.confirm('purchasing.orders.delete', params).subscribe(() =>
      this.actions.run('delete', this.api.deletePurchaseOrder(order.id), () => {
        this.toasts.success(this.translate.instant('purchasing.orders.deleted', params));
        void this.router.navigate(['/pedidos-a-proveedor']);
      }),
    );
  }
}
