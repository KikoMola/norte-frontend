import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import {
  type PurchaseOrder,
  PurchaseOrdersService,
  type SupplierInvoice,
  type SupplierInvoiceInput,
  SupplierInvoicesService,
} from '../../api';
import { DocumentLines } from '../../core/documents/document-lines';
import { DocumentLinesPanel } from '../../core/documents/document-lines-panel';
import { injectPaymentMethodOptions } from '../../core/documents/payment-methods';
import { CompanyField } from '../../core/forms/company-field';
import { DateField, ISO_DATE } from '../../core/forms/date-field';
import { FormMessages } from '../../core/forms/form-messages';
import { FormSaver } from '../../core/forms/form-saver';
import { Detail } from '../../core/http/detail';
import { DetailState } from '../../core/http/detail-state';
import { handles } from '../../core/http/http-context';
import { todayIso } from '../../core/i18n/formatter';
import { Alert } from '../../ui/alert/alert';
import { Button } from '../../ui/button/button';
import { Field } from '../../ui/field/field';
import { Input } from '../../ui/input/input';
import { PageHeader } from '../../ui/page-header/page-header';
import { Panel } from '../../ui/panel/panel';
import { Select } from '../../ui/select/select';
import { Textarea } from '../../ui/textarea/textarea';
import { Toasts } from '../../ui/toast/toast';

/**
 * Alta y edición de una factura recibida, con el número que le puso el proveedor. Desde un pedido
 * (`/facturas-recibidas/nueva?pedido=…`) llega con sus líneas. Solo se edita mientras no se registra.
 */
@Component({
  selector: 'app-supplier-invoice-editor-page',
  imports: [
    Alert,
    Input,
    Select,
    Button,
    CompanyField,
    DateField,
    DetailState,
    DocumentLinesPanel,
    Field,
    FormMessages,
    PageHeader,
    Panel,
    ReactiveFormsModule,
    Textarea,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if (supplierInvoiceId() && !detail.loaded()) {
      <app-detail-state
        [detail]="detail"
        [heading]="'purchasing.invoices.title' | translate"
        backLink="/facturas-recibidas"
      />
    } @else {
      @let invoice = detail.value();
      <app-page-header
        [heading]="
          invoice
            ? ('purchasing.invoices.editTitle' | translate: { number: invoice.number })
            : ('purchasing.invoices.new' | translate)
        "
        [back]="invoice?.number ?? ('purchasing.invoices.title' | translate)"
        [backLink]="invoice ? ['/facturas-recibidas', invoice.id] : '/facturas-recibidas'"
      >
        <button
          appButton
          variant="primary"
          type="submit"
          form="supplier-invoice-form"
          [loading]="saver.saving()"
        >
          {{ 'purchasing.invoices.save' | translate }}
        </button>
      </app-page-header>

      <form
        id="supplier-invoice-form"
        class="flex flex-col gap-10"
        [formGroup]="form"
        (ngSubmit)="save()"
        novalidate
      >
        <app-form-messages [saver]="saver" (reload)="detail.reload()" />
        @if (order.value(); as order) {
          <app-alert tone="info">{{
            'purchasing.invoices.fromOrder' | translate: { number: order.number }
          }}</app-alert>
        }

        <app-panel [heading]="'documents.data' | translate">
          <div
            class="grid grid-cols-[minmax(0,2fr)_repeat(2,minmax(0,1fr))] gap-x-5 gap-y-4 max-[900px]:grid-cols-2 max-[640px]:grid-cols-1"
          >
            <app-company-field
              class="max-[900px]:col-span-full"
              party="supplier"
              [control]="form.controls.supplierId"
              [name]="supplierName()"
              [label]="'purchasing.supplier' | translate"
              [error]="saver.errorFor('supplierId')"
              required
            />
            <app-field
              [label]="'purchasing.invoices.supplierNumber' | translate"
              [hint]="'purchasing.invoices.supplierNumberHelp' | translate"
              [error]="saver.errorFor('supplierNumber')"
              required
            >
              <input appInput formControlName="supplierNumber" maxlength="60" autocomplete="off" />
            </app-field>
            <app-date-field
              [control]="form.controls.issueDate"
              [label]="'purchasing.invoices.issueDate' | translate"
              [error]="saver.errorFor('issueDate')"
              required
            />
            <app-field
              [label]="'purchasing.invoices.paymentMethod' | translate"
              [error]="saver.errorFor('paymentMethodId')"
            >
              <app-select formControlName="paymentMethodId" [options]="paymentMethods()" />
            </app-field>
            <app-field
              [label]="'purchasing.invoices.withholding' | translate"
              [error]="saver.errorFor('withholdingTaxTypeId')"
            >
              <app-select
                formControlName="withholdingTaxTypeId"
                [options]="documentLines.withholdingOptions()"
              />
            </app-field>
          </div>
        </app-panel>

        <app-document-lines [lines]="documentLines" [errorFor]="saver.errorFor" />

        <app-panel [heading]="'documents.notes' | translate">
          <app-field
            class="max-w-[720px]"
            [label]="'purchasing.invoices.notesHelp' | translate"
            [error]="saver.errorFor('notes')"
          >
            <textarea appTextarea formControlName="notes" rows="3" maxlength="1000"></textarea>
          </app-field>
          <p class="mt-4 text-small text-text-2">{{ 'documents.totalsOnSave' | translate }}</p>
        </app-panel>
      </form>
    }
  `,
})
export class SupplierInvoiceEditorPage {
  private readonly api = inject(SupplierInvoicesService);
  private readonly orders = inject(PurchaseOrdersService);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  private readonly translate = inject(TranslateService);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly supplierInvoiceId = input<string>();
  /** Parámetro de la URL: el pedido que se factura. */
  readonly pedido = input<string>();

  protected readonly detail = new Detail<SupplierInvoice>(this.supplierInvoiceId, (id) =>
    this.api.getSupplierInvoice(id, { observe: 'response', context: handles(404) }),
  );
  protected readonly order = new Detail<PurchaseOrder>(
    () => (this.supplierInvoiceId() ? undefined : this.pedido()),
    (id) => this.orders.getPurchaseOrder(id, { observe: 'response' }),
  );
  protected readonly paymentMethods = injectPaymentMethodOptions('purchasing.invoices.noMethod');
  protected readonly documentLines: DocumentLines = new DocumentLines({ purchase: true });
  protected readonly form = this.fb.group({
    supplierId: this.fb.control<string | null>(null, Validators.required),
    issueDate: [todayIso(), [Validators.required, Validators.pattern(ISO_DATE)]],
    supplierNumber: ['', [Validators.required, Validators.maxLength(60)]],
    paymentMethodId: [''],
    withholdingTaxTypeId: [''],
    notes: ['', Validators.maxLength(1000)],
    lines: this.documentLines.lines,
  });
  protected readonly saver = new FormSaver(this.form, {
    'supplier_invoice.number.duplicate': 'supplierNumber',
  });

  protected readonly supplierName = computed(
    () => this.detail.value()?.supplier.name ?? this.order.value()?.supplier.name ?? '',
  );

  constructor() {
    effect(() => {
      const invoice = this.detail.value();
      if (invoice) {
        this.form.patchValue({
          supplierId: invoice.supplier.id,
          issueDate: invoice.issueDate,
          supplierNumber: invoice.supplierNumber,
          paymentMethodId: invoice.paymentMethodId ?? '',
          withholdingTaxTypeId: invoice.withholdingTaxTypeId ?? '',
          notes: invoice.notes ?? '',
        });
        this.documentLines.load(invoice.lines);
        this.saver.stale.set(false);
      }
    });
    effect(() => {
      if (
        !this.supplierInvoiceId() &&
        !this.pedido() &&
        this.documentLines.ready() &&
        !this.documentLines.lines.length
      ) {
        this.documentLines.add();
      }
    });
    effect(() => {
      const order = this.order.value();
      if (order) {
        this.form.controls.supplierId.setValue(order.supplier.id);
        this.documentLines.load(order.lines);
      }
    });
  }

  protected save(): void {
    const current = this.detail.loaded();
    this.saver.submit(
      (key) =>
        current
          ? this.api.updateSupplierInvoice(
              current.value.id,
              this.toInput(current.value.purchaseOrder?.id),
              { 'If-Match': current.etag },
              { context: handles(409, 412, 422) },
            )
          : this.api.createSupplierInvoice(
              this.toInput(this.pedido()),
              { 'Idempotency-Key': key },
              { context: handles(409, 422) },
            ),
      (invoice) => {
        this.toasts.success(
          this.translate.instant('purchasing.invoices.saved', { number: invoice.number }),
        );
        void this.router.navigate(['/facturas-recibidas', invoice.id]);
      },
    );
  }

  private toInput(purchaseOrderId: string | undefined): SupplierInvoiceInput {
    const value = this.form.getRawValue();
    return {
      supplierId: value.supplierId!,
      issueDate: value.issueDate,
      supplierNumber: value.supplierNumber.trim(),
      purchaseOrderId: purchaseOrderId ?? null,
      paymentMethodId: value.paymentMethodId || null,
      withholdingTaxTypeId: value.withholdingTaxTypeId || null,
      notes: value.notes.trim() || null,
      lines: this.documentLines.toInput(),
    };
  }
}
