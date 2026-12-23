import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { type SalesOrder, type SalesOrderInput, SalesOrdersService } from '../../api';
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
import { Checkbox } from '../../ui/checkbox/checkbox';
import { Field } from '../../ui/field/field';
import { Input } from '../../ui/input/input';
import { PageHeader } from '../../ui/page-header/page-header';
import { Panel } from '../../ui/panel/panel';
import { Textarea } from '../../ui/textarea/textarea';
import { Toasts } from '../../ui/toast/toast';

/** Alta y edición de un pedido de venta; se puede cambiar mientras no haya nada entregado ni facturado. */
@Component({
  selector: 'app-sales-order-editor-page',
  imports: [
    Button,
    Checkbox,
    CompanyField,
    DateField,
    DetailState,
    DocumentLinesPanel,
    Field,
    FormMessages,
    Input,
    PageHeader,
    Panel,
    ReactiveFormsModule,
    Textarea,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if (salesOrderId() && !detail.loaded()) {
      <app-detail-state
        [detail]="detail"
        [heading]="'sales.orders.title' | translate"
        backLink="/pedidos"
      />
    } @else {
      @let order = detail.value();
      <app-page-header
        [heading]="
          order
            ? ('sales.orders.editTitle' | translate: { number: order.number })
            : ('sales.orders.new' | translate)
        "
        [back]="order?.number ?? ('sales.orders.title' | translate)"
        [backLink]="order ? ['/pedidos', order.id] : '/pedidos'"
      >
        <button
          appButton
          variant="primary"
          type="submit"
          form="order-form"
          [loading]="saver.saving()"
        >
          {{ 'sales.orders.save' | translate }}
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
            class="grid grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))] gap-x-5 gap-y-4 max-[900px]:grid-cols-2 max-[640px]:grid-cols-1"
          >
            <app-company-field
              class="max-[900px]:col-span-full"
              party="customer"
              [control]="form.controls.customerId"
              [name]="customerName()"
              [label]="'sales.customer' | translate"
              [error]="saver.errorFor('customerId')"
              required
            />
            <app-date-field
              [control]="form.controls.orderDate"
              [label]="'sales.orders.orderDate' | translate"
              [error]="saver.errorFor('orderDate')"
              required
            />
            <app-date-field
              [control]="form.controls.expectedDate"
              [label]="'sales.orders.expectedDate' | translate"
              [error]="saver.errorFor('expectedDate')"
            />
            <app-field
              [label]="'sales.orders.customerReference' | translate"
              [error]="saver.errorFor('customerReference')"
            >
              <input appInput formControlName="customerReference" maxlength="60" />
            </app-field>
            <app-checkbox class="col-span-full" formControlName="equivalenceSurcharge">{{
              'documents.equivalenceSurcharge' | translate
            }}</app-checkbox>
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
export class SalesOrderEditorPage {
  private readonly api = inject(SalesOrdersService);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  private readonly translate = inject(TranslateService);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly salesOrderId = input<string>();

  protected readonly detail = new Detail<SalesOrder>(this.salesOrderId, (id) =>
    this.api.getSalesOrder(id, { observe: 'response', context: handles(404) }),
  );
  protected readonly documentLines: DocumentLines = new DocumentLines({
    customerId: () => this.form.controls.customerId.value,
  });
  protected readonly form = this.fb.group({
    customerId: this.fb.control<string | null>(null, Validators.required),
    orderDate: [todayIso(), [Validators.required, Validators.pattern(ISO_DATE)]],
    expectedDate: ['', Validators.pattern(ISO_DATE)],
    customerReference: ['', Validators.maxLength(60)],
    equivalenceSurcharge: [false],
    notes: ['', Validators.maxLength(1000)],
    lines: this.documentLines.lines,
  });
  protected readonly saver = new FormSaver(this.form);

  protected readonly customerName = computed(() => this.detail.value()?.customer.name ?? '');

  constructor() {
    effect(() => {
      const order = this.detail.value();
      if (order) {
        this.form.patchValue({
          customerId: order.customer.id,
          orderDate: order.orderDate,
          expectedDate: order.expectedDate ?? '',
          customerReference: order.customerReference ?? '',
          equivalenceSurcharge: order.equivalenceSurcharge,
          notes: order.notes ?? '',
        });
        this.documentLines.load(order.lines);
        this.saver.stale.set(false);
      }
    });
    effect(() => {
      if (!this.salesOrderId() && this.documentLines.ready() && !this.documentLines.lines.length) {
        this.documentLines.add();
      }
    });
  }

  protected save(): void {
    const current = this.detail.loaded();
    this.saver.submit(
      (key) =>
        current
          ? this.api.updateSalesOrder(
              current.value.id,
              this.toInput(),
              { 'If-Match': current.etag },
              { context: handles(409, 412, 422) },
            )
          : this.api.createSalesOrder(
              this.toInput(),
              { 'Idempotency-Key': key },
              { context: handles(409, 422) },
            ),
      (order) => {
        this.toasts.success(this.translate.instant('sales.orders.saved', { number: order.number }));
        void this.router.navigate(['/pedidos', order.id]);
      },
    );
  }

  private toInput(): SalesOrderInput {
    const value = this.form.getRawValue();
    return {
      customerId: value.customerId!,
      orderDate: value.orderDate,
      expectedDate: value.expectedDate || null,
      customerReference: value.customerReference.trim() || null,
      equivalenceSurcharge: value.equivalenceSurcharge,
      notes: value.notes.trim() || null,
      lines: this.documentLines.toInput(),
    };
  }
}
