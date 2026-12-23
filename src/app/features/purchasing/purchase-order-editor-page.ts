import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { type PurchaseOrder, type PurchaseOrderInput, PurchaseOrdersService } from '../../api';
import { DocumentLines } from '../../core/documents/document-lines';
import { DocumentLinesPanel } from '../../core/documents/document-lines-panel';
import { CompanyField } from '../../core/forms/company-field';
import { DateField, ISO_DATE } from '../../core/forms/date-field';
import { FormMessages } from '../../core/forms/form-messages';
import { FormSaver } from '../../core/forms/form-saver';
import { Detail } from '../../core/http/detail';
import { DetailState } from '../../core/http/detail-state';
import { handles } from '../../core/http/http-context';
import { todayIso } from '../../core/i18n/formatter';
import { Button } from '../../ui/button/button';
import { Field } from '../../ui/field/field';
import { PageHeader } from '../../ui/page-header/page-header';
import { Panel } from '../../ui/panel/panel';
import { Textarea } from '../../ui/textarea/textarea';
import { Toasts } from '../../ui/toast/toast';

/** Alta y edición de un pedido a proveedor; se puede cambiar mientras no se haya recibido nada. */
@Component({
  selector: 'app-purchase-order-editor-page',
  imports: [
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
    @if (purchaseOrderId() && !detail.loaded()) {
      <app-detail-state
        [detail]="detail"
        [heading]="'purchasing.orders.title' | translate"
        backLink="/pedidos-a-proveedor"
      />
    } @else {
      @let order = detail.value();
      <app-page-header
        [heading]="
          order
            ? ('purchasing.orders.editTitle' | translate: { number: order.number })
            : ('purchasing.orders.new' | translate)
        "
        [back]="order?.number ?? ('purchasing.orders.title' | translate)"
        [backLink]="order ? ['/pedidos-a-proveedor', order.id] : '/pedidos-a-proveedor'"
      >
        <button
          appButton
          variant="primary"
          type="submit"
          form="order-form"
          [loading]="saver.saving()"
        >
          {{ 'purchasing.orders.save' | translate }}
        </button>
      </app-page-header>

      <form
        id="order-form"
        class="flex flex-col gap-10"
        [formGroup]="form"
        (ngSubmit)="save()"
        novalidate
      >
        <app-form-messages [saver]="saver" (reload)="detail.reload()" />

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
            <app-date-field
              [control]="form.controls.orderDate"
              [label]="'purchasing.orders.orderDate' | translate"
              [error]="saver.errorFor('orderDate')"
              required
            />
            <app-date-field
              [control]="form.controls.expectedDate"
              [label]="'purchasing.orders.expectedDate' | translate"
              [error]="saver.errorFor('expectedDate')"
            />
          </div>
        </app-panel>

        <app-document-lines [lines]="documentLines" [errorFor]="saver.errorFor" />

        <app-panel [heading]="'documents.notes' | translate">
          <app-field
            class="max-w-[720px]"
            [label]="'documents.notesHelp' | translate"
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
export class PurchaseOrderEditorPage {
  private readonly api = inject(PurchaseOrdersService);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  private readonly translate = inject(TranslateService);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly purchaseOrderId = input<string>();

  protected readonly detail = new Detail<PurchaseOrder>(this.purchaseOrderId, (id) =>
    this.api.getPurchaseOrder(id, { observe: 'response', context: handles(404) }),
  );
  protected readonly documentLines: DocumentLines = new DocumentLines({ purchase: true });
  protected readonly form = this.fb.group({
    supplierId: this.fb.control<string | null>(null, Validators.required),
    orderDate: [todayIso(), [Validators.required, Validators.pattern(ISO_DATE)]],
    expectedDate: ['', Validators.pattern(ISO_DATE)],
    notes: ['', Validators.maxLength(1000)],
    lines: this.documentLines.lines,
  });
  protected readonly saver = new FormSaver(this.form);

  protected readonly supplierName = computed(() => this.detail.value()?.supplier.name ?? '');

  constructor() {
    effect(() => {
      const order = this.detail.value();
      if (order) {
        this.form.patchValue({
          supplierId: order.supplier.id,
          orderDate: order.orderDate,
          expectedDate: order.expectedDate ?? '',
          notes: order.notes ?? '',
        });
        this.documentLines.load(order.lines);
        this.saver.stale.set(false);
      }
    });
    effect(() => {
      if (
        !this.purchaseOrderId() &&
        this.documentLines.ready() &&
        !this.documentLines.lines.length
      ) {
        this.documentLines.add();
      }
    });
  }

  protected save(): void {
    const current = this.detail.loaded();
    this.saver.submit(
      (key) =>
        current
          ? this.api.updatePurchaseOrder(
              current.value.id,
              this.toInput(),
              { 'If-Match': current.etag },
              { context: handles(409, 412, 422) },
            )
          : this.api.createPurchaseOrder(
              this.toInput(),
              { 'Idempotency-Key': key },
              { context: handles(409, 422) },
            ),
      (order) => {
        this.toasts.success(
          this.translate.instant('purchasing.orders.saved', { number: order.number }),
        );
        void this.router.navigate(['/pedidos-a-proveedor', order.id]);
      },
    );
  }

  private toInput(): PurchaseOrderInput {
    const value = this.form.getRawValue();
    return {
      supplierId: value.supplierId!,
      orderDate: value.orderDate,
      expectedDate: value.expectedDate || null,
      notes: value.notes.trim() || null,
      lines: this.documentLines.toInput(),
    };
  }
}
