import { ChangeDetectionStrategy, Component, Injector, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { map } from 'rxjs';

import { type InvoicePayment, type SupplierInvoice, SupplierInvoicesService } from '../../api';
import { Can } from '../../core/auth/can';
import { Session } from '../../core/auth/session';
import { DocumentSheet } from '../../core/documents/document-sheet';
import { PaymentDialog, type PaymentRequest } from '../../core/documents/payment-dialog';
import { Settlement } from '../../core/documents/settlement';
import { injectConfirm } from '../../core/forms/confirm';
import { Actions } from '../../core/http/actions';
import { Detail, type Loaded, toLoaded } from '../../core/http/detail';
import { DetailState } from '../../core/http/detail-state';
import { handles } from '../../core/http/http-context';
import { injectFormatter } from '../../core/i18n/formatter';
import { Alert } from '../../ui/alert/alert';
import { Badge } from '../../ui/badge/badge';
import { Button } from '../../ui/button/button';
import { Description } from '../../ui/description-list/description-list';
import { Dialogs } from '../../ui/dialog/dialog';
import { Icon } from '../../ui/icon/icon';
import { Menu, MenuItem, MenuTrigger } from '../../ui/menu/menu';
import { PageHeader } from '../../ui/page-header/page-header';
import { Panel } from '../../ui/panel/panel';
import { Toasts } from '../../ui/toast/toast';
import { SUPPLIER_INVOICE_TONES, supplierInvoiceState } from './purchasing-format';

/**
 * Una factura de proveedor. En borrador se revisa y se registra, que es cuando pasa a deberse; después, se pagan sus
 * vencimientos. Registrada ya no se edita: si está mal, se anula.
 */
@Component({
  selector: 'app-supplier-invoice-page',
  imports: [
    Alert,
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
    Settlement,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if (detail.value(); as invoice) {
      @let state = stateOf(invoice);
      <app-page-header
        [heading]="'purchasing.invoices.heading' | translate: { number: invoice.supplierNumber }"
        [back]="'purchasing.invoices.title' | translate"
        backLink="/facturas-recibidas"
      >
        <app-badge headerBadge [tone]="tones[state]">{{
          'purchasing.invoices.state.' + state | translate
        }}</app-badge>
        @if (invoice.status === 'draft') {
          <ng-container *appCan="'supplier-invoice:edit'">
            <button
              appButton
              type="button"
              variant="ghost"
              [loading]="actions.busy() === 'delete'"
              (click)="remove(invoice)"
            >
              <app-icon name="lucideTrash2" />{{ 'common.delete' | translate }}
            </button>
            <a appButton routerLink="editar">
              <app-icon name="lucidePencil" />{{ 'common.edit' | translate }}
            </a>
            <button
              appButton
              type="button"
              variant="primary"
              [loading]="actions.busy() === 'register'"
              (click)="register(invoice)"
            >
              <app-icon name="lucideCheck" />{{ 'purchasing.invoices.register' | translate }}
            </button>
          </ng-container>
        }
        @if (invoice.status === 'registered') {
          @if (invoice.paymentStatus !== 'paid') {
            <button
              *appCan="'supplier-invoice:pay'"
              appButton
              type="button"
              variant="primary"
              (click)="pay(invoice)"
            >
              <app-icon name="lucideBanknote" />{{ 'purchasing.invoices.pay' | translate }}
            </button>
          }
          @if (invoice.paymentStatus === 'unpaid') {
            <ng-container *appCan="'supplier-invoice:edit'">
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
                  <button appMenuItem type="button" (click)="annul(invoice)">
                    <app-icon name="lucideX" />{{ 'purchasing.invoices.void' | translate }}
                  </button>
                </app-menu>
              </ng-template>
            </ng-container>
          }
        }
      </app-page-header>

      @if (invoice.overdue) {
        <app-alert tone="err" [heading]="'purchasing.invoices.overdueTitle' | translate">
          {{
            'purchasing.invoices.overdue'
              | translate: { amount: format.money(invoice.totals.outstanding) }
          }}
        </app-alert>
      }

      <div
        class="grid grid-cols-[minmax(0,1fr)_320px] items-start gap-x-12 gap-y-10 max-[1160px]:grid-cols-1"
      >
        <app-document-sheet
          [partyLabel]="'purchasing.supplier' | translate"
          [party]="invoice.supplier"
          [lines]="invoice.lines"
          [taxes]="invoice.taxes"
          [totals]="invoice.totals"
          [notes]="invoice.notes"
        >
          <div appDescription [term]="'purchasing.invoices.viewDate' | translate" numeric>
            {{ format.date(invoice.issueDate) }}
          </div>
          <div appDescription [term]="'purchasing.invoices.ownNumber' | translate" numeric>
            {{ invoice.number }}
          </div>
          @if (invoice.purchaseOrder; as order) {
            <div appDescription [term]="'purchasing.invoices.order' | translate" numeric>
              <a class="entity" [routerLink]="['/pedidos-a-proveedor', order.id]">{{
                order.number
              }}</a>
            </div>
          }
        </app-document-sheet>

        @if (invoice.status === 'registered') {
          <app-settlement
            direction="payable"
            [totals]="invoice.totals"
            [dues]="invoice.dues"
            [payments]="invoice.payments"
            [overdue]="invoice.overdue"
            [removable]="session.can('supplier-invoice:pay')"
            (remove)="removePayment(invoice, $event)"
          />
        } @else {
          <app-panel [heading]="'purchasing.invoices.state.' + state | translate">
            <p class="text-text-2">
              {{ 'purchasing.invoices.' + invoice.status + 'Help' | translate }}
            </p>
          </app-panel>
        }
      </div>
    } @else {
      <app-detail-state
        [detail]="detail"
        [heading]="'purchasing.invoices.title' | translate"
        backLink="/facturas-recibidas"
      />
    }
  `,
})
export class SupplierInvoicePage {
  readonly supplierInvoiceId = input.required<string>();

  protected readonly session = inject(Session);
  private readonly api = inject(SupplierInvoicesService);
  private readonly confirm = injectConfirm();
  private readonly dialogs = inject(Dialogs);
  private readonly injector = inject(Injector);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  private readonly translate = inject(TranslateService);
  protected readonly format = injectFormatter();
  protected readonly actions = new Actions<'register' | 'void' | 'delete' | 'removePayment'>();
  protected readonly tones = SUPPLIER_INVOICE_TONES;
  protected readonly stateOf = supplierInvoiceState;

  protected readonly detail = new Detail<SupplierInvoice>(this.supplierInvoiceId, (id) =>
    this.api.getSupplierInvoice(id, { observe: 'response', context: handles(404) }),
  );

  protected register(invoice: SupplierInvoice): void {
    this.actions.run(
      'register',
      this.api
        .registerSupplierInvoice(
          invoice.id,
          { 'If-Match': this.detail.loaded()!.etag },
          { observe: 'response' },
        )
        .pipe(map(toLoaded)),
      (registered) => this.update(registered, 'registered'),
    );
  }

  protected pay(invoice: SupplierInvoice): void {
    const request: PaymentRequest<Loaded<SupplierInvoice>> = {
      direction: 'payable',
      outstanding: invoice.totals.outstanding,
      paymentMethodId: invoice.paymentMethodId,
      submit: (input, key) =>
        this.api
          .paySupplierInvoice(
            invoice.id,
            input,
            { 'Idempotency-Key': key },
            { observe: 'response', context: handles(409, 422) },
          )
          .pipe(map(toLoaded)),
    };
    this.dialogs
      .open<unknown, Loaded<SupplierInvoice>>(PaymentDialog, request, this.injector)
      .subscribe((paid) => paid && this.update(paid, 'paid'));
  }

  protected removePayment(invoice: SupplierInvoice, payment: InvoicePayment): void {
    this.actions.run(
      'removePayment',
      this.api
        .removeSupplierInvoicePayment(invoice.id, payment.id, { observe: 'response' })
        .pipe(map(toLoaded)),
      (updated) => this.update(updated, 'paymentRemoved'),
    );
  }

  protected annul(invoice: SupplierInvoice): void {
    this.confirm('purchasing.invoices.void', { number: invoice.supplierNumber }).subscribe(() =>
      this.actions.run(
        'void',
        this.api
          .voidSupplierInvoice(
            invoice.id,
            { 'If-Match': this.detail.loaded()!.etag },
            { observe: 'response' },
          )
          .pipe(map(toLoaded)),
        (voided) => this.update(voided, 'voided'),
      ),
    );
  }

  protected remove(invoice: SupplierInvoice): void {
    const params = { number: invoice.supplierNumber };
    this.confirm('purchasing.invoices.delete', params).subscribe(() =>
      this.actions.run('delete', this.api.deleteSupplierInvoice(invoice.id), () => {
        this.toasts.success(this.translate.instant('purchasing.invoices.deleted', params));
        void this.router.navigate(['/facturas-recibidas']);
      }),
    );
  }

  private update(loaded: Loaded<SupplierInvoice>, message: string): void {
    this.detail.loaded.set(loaded);
    this.toasts.success(
      this.translate.instant(`purchasing.invoices.${message}`, {
        number: loaded.value.supplierNumber,
      }),
    );
  }
}
