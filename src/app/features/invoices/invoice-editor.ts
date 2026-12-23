import { DOCUMENT } from '@angular/common';
import { HttpResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { rxResource, takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormArray, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Observable, catchError, map, of, switchMap } from 'rxjs';

import {
  CompaniesService,
  type Invoice,
  type InvoiceDraftInput,
  InvoicesService,
  PaymentMethodsService,
  type Product,
  ProductsService,
  TaxesService,
} from '../../api';
import { Can } from '../../core/auth/can';
import { applyServerErrors, controlErrorMessage } from '../../core/forms/server-errors';
import { handles, toProblem } from '../../core/http/http-context';
import { I18n } from '../../core/i18n/i18n';
import { formatMoney, formatPercent } from '../../core/i18n/format';
import { Alert } from '../../ui/alert/alert';
import { Button } from '../../ui/button/button';
import { Checkbox } from '../../ui/checkbox/checkbox';
import { Combobox, type ComboboxOption } from '../../ui/combobox/combobox';
import { DatePicker } from '../../ui/date-picker/date-picker';
import { Field } from '../../ui/field/field';
import { Icon } from '../../ui/icon/icon';
import { LineEditor, type LineGroup } from '../../ui/line-editor/line-editor';
import { PageHeader } from '../../ui/page-header/page-header';
import { Panel } from '../../ui/panel/panel';
import { Select, type SelectOption } from '../../ui/select/select';
import { Textarea } from '../../ui/textarea/textarea';
import { Toasts } from '../../ui/toast/toast';
import { Totals } from '../../ui/totals/totals';
import { toContractNumber, toFieldNumber, totalsRows } from './invoice-format';

const UNITS = ['unit', 'hour', 'day', 'month', 'kg', 'km', 'm', 'm2', 'l'] as const;
const DECIMAL = /^-?\d{1,15}([.,]\d{1,4})?$/;
const PERCENT = /^\d{1,3}([.,]\d{1,4})?$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Editor de una factura en borrador (paso 1.19). Los totales los calcula el servidor al guardar
 * (mismo redondeo que al emitir, ADR 0010); mientras hay cambios sin guardar se avisa. Emitir guarda antes lo que haya
 * cambiado y después asigna el número: desde ahí la factura ya no se edita.
 */
@Component({
  selector: 'app-invoice-editor',
  imports: [
    Alert,
    Button,
    Can,
    Checkbox,
    Combobox,
    DatePicker,
    Field,
    Icon,
    LineEditor,
    PageHeader,
    Panel,
    ReactiveFormsModule,
    Select,
    Textarea,
    Totals,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-page-header
      [heading]="
        saved()
          ? ('invoices.editor.editTitle' | translate)
          : ('invoices.editor.newTitle' | translate)
      "
      [back]="'invoices.list.title' | translate"
      backLink="/facturas"
    >
      <!-- Arriba y no al pie: los avisos salen abajo a la derecha y taparían las acciones. -->
      @if (saved()) {
        <button appButton type="button" variant="ghost" [loading]="deleting()" (click)="remove()">
          <app-icon name="lucideTrash2" />{{ 'invoices.editor.delete' | translate }}
        </button>
      }
      <button appButton type="submit" form="invoice-form" [loading]="saving()">
        {{ 'invoices.editor.save' | translate }}
      </button>
      <button
        *appCan="'invoice:issue'"
        appButton
        variant="primary"
        type="button"
        [loading]="issuing()"
        (click)="issue()"
      >
        <app-icon name="lucideSend" />{{ 'invoices.editor.issue' | translate }}
      </button>
    </app-page-header>

    <form
      id="invoice-form"
      class="flex flex-col gap-10"
      [formGroup]="form"
      (ngSubmit)="save()"
      novalidate
    >
      @if (stale()) {
        <app-alert tone="warn" [heading]="'invoices.editor.staleTitle' | translate">
          {{ 'invoices.editor.stale' | translate }}
        </app-alert>
      }

      <app-panel [heading]="'invoices.editor.header' | translate">
        <div
          class="grid grid-cols-[minmax(0,1.8fr)_repeat(3,minmax(0,1fr))] gap-x-5 gap-y-4 max-[1240px]:grid-cols-2 max-[640px]:grid-cols-1"
        >
          <app-field
            [label]="'invoices.editor.customer' | translate"
            [error]="errorFor('customerId')"
            required
          >
            <app-combobox
              formControlName="customerId"
              [options]="customerOptions()"
              [label]="saved()?.customer?.name ?? ''"
              [placeholder]="'invoices.editor.customerPlaceholder' | translate"
              [emptyText]="'invoices.editor.noCustomers' | translate"
              [toggleLabel]="'invoices.editor.showCustomers' | translate"
              (query)="customerQuery.set($event)"
            />
          </app-field>
          <app-field
            [label]="'invoices.editor.issueDate' | translate"
            [hint]="'invoices.editor.issueDateHelp' | translate"
            [error]="errorFor('issueDate')"
            required
          >
            <app-date-picker
              formControlName="issueDate"
              [openLabel]="'invoices.editor.openCalendar' | translate"
              [previousLabel]="'invoices.editor.previousMonth' | translate"
              [nextLabel]="'invoices.editor.nextMonth' | translate"
            />
          </app-field>
          <app-field
            [label]="'invoices.editor.paymentMethod' | translate"
            [hint]="'invoices.editor.paymentMethodHelp' | translate"
            [error]="errorFor('paymentMethodId')"
          >
            <app-select formControlName="paymentMethodId" [options]="paymentMethodOptions()" />
          </app-field>
          <app-field
            [label]="'invoices.editor.withholding' | translate"
            [error]="errorFor('withholdingTaxTypeId')"
          >
            <app-select formControlName="withholdingTaxTypeId" [options]="withholdingOptions()" />
          </app-field>
          <app-checkbox class="col-span-full" formControlName="equivalenceSurcharge">
            {{ 'invoices.editor.equivalenceSurcharge' | translate }}
          </app-checkbox>
        </div>
      </app-panel>

      <app-panel [heading]="'invoices.editor.lines' | translate">
        <app-line-editor
          [lines]="lines"
          [productOptions]="productOptions()"
          [unitOptions]="unitOptions()"
          [vatOptions]="vatOptions()"
          [bases]="bases()"
          [errorFor]="errorForFn"
          (productQuery)="productQuery.set($event)"
          (productPicked)="fillFromProduct($event.index, $event.option.value)"
          (add)="addLine()"
          (remove)="removeLine($event)"
        />
        @if (errorFor('lines'); as error) {
          <p class="mt-3 text-small text-err" role="alert">{{ error }}</p>
        }
      </app-panel>

      <div
        class="grid grid-cols-[minmax(0,1fr)_minmax(0,380px)] items-start gap-x-14 gap-y-10 max-[900px]:grid-cols-1"
      >
        <app-panel [heading]="'invoices.editor.notes' | translate">
          <app-field [label]="'invoices.editor.notesLabel' | translate" [error]="errorFor('notes')">
            <textarea appTextarea formControlName="notes" rows="3" maxlength="1000"></textarea>
          </app-field>
        </app-panel>
        <app-panel [heading]="'invoices.editor.totals' | translate">
          @if (saved(); as invoice) {
            <app-totals
              [rows]="totals()"
              [totalLabel]="'invoices.totals.total' | translate"
              [total]="money(invoice.totals.total)"
            />
          } @else {
            <p class="text-text-2">{{ 'invoices.editor.totalsAfterSave' | translate }}</p>
          }
          @if (form.dirty && saved()) {
            <p class="mt-3 text-small text-text-2" role="status">
              {{ 'invoices.editor.unsaved' | translate }}
            </p>
          }
        </app-panel>
      </div>
    </form>
  `,
})
export class InvoiceEditor {
  private readonly api = inject(InvoicesService);
  private readonly companies = inject(CompaniesService);
  private readonly products = inject(ProductsService);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  private readonly translate = inject(TranslateService);
  private readonly i18n = inject(I18n);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly document = inject(DOCUMENT);
  private readonly fb = inject(NonNullableFormBuilder);

  /** El borrador guardado y su ETag; sin ellos, es una factura nueva. */
  readonly invoice = input<Invoice>();
  readonly etag = input('');
  /** Al emitir un borrador ya guardado: la página que lo muestra pasa a la vista de factura emitida. */
  readonly issued = output<{ invoice: Invoice; etag: string }>();

  protected readonly form = this.fb.group({
    customerId: this.fb.control<string | null>(null, Validators.required),
    issueDate: [
      new Date().toISOString().slice(0, 10),
      [Validators.required, Validators.pattern(ISO_DATE)],
    ],
    paymentMethodId: [''],
    withholdingTaxTypeId: [''],
    equivalenceSurcharge: [false],
    notes: ['', Validators.maxLength(1000)],
    lines: new FormArray<LineGroup>([]),
  });

  protected readonly saved = signal<Invoice | null>(null);
  private currentEtag = '';
  protected readonly saving = signal(false);
  protected readonly issuing = signal(false);
  protected readonly deleting = signal(false);
  protected readonly stale = signal(false);
  private idempotencyKey = crypto.randomUUID();

  private readonly formEvents = toSignal(this.form.events);
  /** Emite cuando llegan las traducciones de facturas (se cargan con la ruta) y en cada cambio de idioma. */
  private readonly language = toSignal(this.translate.stream('invoices.editor.newTitle'));
  protected readonly customerQuery = signal('');
  protected readonly productQuery = signal('');

  protected get lines() {
    return this.form.controls.lines;
  }

  /** Clientes que coinciden con lo escrito (solo los marcados como cliente). */
  private readonly customers = rxResource({
    params: () => this.customerQuery(),
    stream: ({ params }) =>
      this.companies.listCompanies({ q: params || undefined, limit: 10 }).pipe(
        map((page) => page.items.filter((company) => company.isCustomer)),
        catchError(() => of([])),
      ),
  });
  protected readonly customerOptions = computed<ComboboxOption[]>(() =>
    (this.customers.value() ?? []).map((company) => ({
      value: company.id,
      label: company.name,
      detail: company.taxId,
    })),
  );

  private readonly productResults = rxResource({
    params: () => this.productQuery(),
    stream: ({ params }) =>
      this.products.listProducts({ q: params || undefined, limit: 10 }).pipe(
        map((page) => page.items),
        catchError(() => of([] as Product[])),
      ),
  });
  protected readonly productOptions = computed<ComboboxOption[]>(() =>
    (this.productResults.value() ?? []).map((product) => ({
      value: product.id,
      label: product.name,
      detail: `${product.reference} · ${formatMoney(product.unitPrice, this.i18n.current())}`,
    })),
  );

  private readonly taxTypes = toSignal(
    inject(TaxesService)
      .listTaxTypes()
      .pipe(
        map((list) => list.items),
        catchError(() => of([])),
      ),
    { initialValue: [] },
  );
  private readonly paymentMethods = toSignal(
    inject(PaymentMethodsService)
      .listPaymentMethods()
      .pipe(
        map((list) => list.items),
        catchError(() => of([])),
      ),
    { initialValue: [] },
  );

  protected readonly vatOptions = computed<SelectOption<string>[]>(() =>
    this.taxTypes()
      .filter((type) => type.kind === 'vat')
      .map((type) => ({
        value: type.id,
        label: type.currentRate
          ? formatPercent(type.currentRate.rate, this.i18n.current())
          : type.name,
      })),
  );
  protected readonly withholdingOptions = computed<SelectOption<string>[]>(() => {
    this.language();
    return [
      { value: '', label: this.translate.instant('invoices.editor.noWithholding') as string },
      ...this.taxTypes()
        .filter((type) => type.kind === 'withholding')
        .map((type) => ({
          value: type.id,
          label: type.currentRate
            ? `${type.name} (${formatPercent(type.currentRate.rate, this.i18n.current())})`
            : type.name,
        })),
    ];
  });
  protected readonly paymentMethodOptions = computed<SelectOption<string>[]>(() => {
    this.language();
    return [
      {
        value: '',
        label: this.translate.instant('invoices.editor.paymentMethodDefault') as string,
      },
      ...this.paymentMethods().map((method) => ({ value: method.id, label: method.name })),
    ];
  });
  protected readonly unitOptions = computed<SelectOption<string>[]>(() => {
    this.language();
    return UNITS.map((unit) => ({
      value: unit,
      label: this.translate.instant(`invoices.units.${unit}`) as string,
    }));
  });

  protected readonly bases = computed(() => {
    this.formEvents();
    const invoice = this.saved();
    return this.lines.controls.map((_, i) =>
      invoice && !this.form.dirty && invoice.lines[i] ? this.money(invoice.lines[i].base) : null,
    );
  });

  protected readonly totals = computed(() => {
    this.language();
    const invoice = this.saved();
    return invoice
      ? totalsRows(
          invoice,
          (key, params) => this.translate.instant(key, params),
          this.i18n.current(),
        )
      : [];
  });

  protected readonly errorForFn = (path: string) => this.errorFor(path);

  constructor() {
    effect(() => {
      const invoice = this.invoice();
      if (invoice) {
        this.load(invoice, this.etag());
      }
    });
    // Factura nueva: una línea vacía para empezar, con el IVA por defecto en cuanto se conozca.
    effect(() => {
      const byDefault = this.taxTypes().find((type) => type.kind === 'vat' && type.isDefault);
      if (!this.invoice() && this.lines.length === 0 && byDefault) {
        this.addLine();
      }
    });
  }

  protected money(value: { amount: string; currency: string }): string {
    return formatMoney(value, this.i18n.current());
  }

  protected errorFor(path: string): string | null {
    this.formEvents();
    this.language();
    return controlErrorMessage(this.form.get(path), this.translate);
  }

  protected addLine(): void {
    const vat = this.taxTypes().find((type) => type.kind === 'vat' && type.isDefault);
    this.lines.push(this.lineGroup({ taxTypeId: vat?.id ?? '' }));
    this.lines.markAsDirty();
  }

  protected removeLine(index: number): void {
    this.lines.removeAt(index);
    this.lines.markAsDirty();
  }

  /** Al elegir un producto, la línea toma su descripción, unidad, precio e IVA. */
  protected fillFromProduct(index: number, productId: string): void {
    const product = this.productResults.value()?.find((candidate) => candidate.id === productId);
    const line = this.lines.at(index);
    if (!product || !line) {
      return;
    }
    line.patchValue({
      productId: product.id,
      description: product.description ? `${product.name}\n${product.description}` : product.name,
      unit: product.unit,
      unitPrice: toFieldNumber(product.unitPrice.amount, this.i18n.current()),
      taxTypeId: product.taxTypeId,
    });
    line.markAsDirty();
  }

  protected save(): void {
    if (this.saving() || this.issuing()) {
      return;
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.focusFirstInvalid();
      return;
    }
    this.saving.set(true);
    this.write().subscribe({
      next: (invoice) => {
        this.saving.set(false);
        this.toasts.success(this.translate.instant('invoices.editor.saved'));
        if (!this.invoice()) {
          void this.router.navigate(['/facturas', invoice.id]);
        }
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.handle(error);
      },
    });
  }

  /** Guarda si hace falta y emite; después se muestra la factura emitida. */
  protected issue(): void {
    if (this.saving() || this.issuing()) {
      return;
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.focusFirstInvalid();
      return;
    }
    this.issuing.set(true);
    const saveFirst: Observable<Invoice> =
      this.form.dirty || !this.saved() ? this.write() : of(this.saved()!);
    saveFirst
      .pipe(
        switchMap((invoice) =>
          this.api.issueInvoice(
            invoice.id,
            { 'If-Match': this.currentEtag, 'Idempotency-Key': crypto.randomUUID() },
            { observe: 'response', context: handles(409, 412, 422) },
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (response) => {
          this.issuing.set(false);
          const issued = response.body!;
          this.toasts.success(
            this.translate.instant('invoices.editor.issued', { number: issued.number }),
          );
          if (this.invoice()) {
            this.issued.emit({ invoice: issued, etag: response.headers.get('ETag') ?? '' });
          } else {
            void this.router.navigate(['/facturas', issued.id]);
          }
        },
        error: (error: unknown) => {
          this.issuing.set(false);
          this.handle(error);
        },
      });
  }

  protected remove(): void {
    const invoice = this.saved();
    if (!invoice || this.deleting()) {
      return;
    }
    this.deleting.set(true);
    this.api
      .deleteInvoice(invoice.id, { context: handles(409) })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.toasts.success(this.translate.instant('invoices.editor.deleted'));
          void this.router.navigate(['/facturas']);
        },
        error: () => this.deleting.set(false),
      });
  }

  /** Crea el borrador o guarda sus cambios con If-Match; deja la respuesta como el último guardado. */
  private write(): Observable<Invoice> {
    const current = this.saved();
    const request: Observable<HttpResponse<Invoice>> = current
      ? this.api.updateInvoice(
          current.id,
          this.toInput(),
          { 'If-Match': this.currentEtag },
          {
            observe: 'response',
            context: handles(409, 412, 422),
          },
        )
      : this.api.createInvoice(
          this.toInput(),
          { 'Idempotency-Key': this.idempotencyKey },
          {
            observe: 'response',
            context: handles(422),
          },
        );
    return request.pipe(
      map((response) => {
        this.apply(response.body!, response.headers.get('ETag') ?? '');
        return response.body!;
      }),
      takeUntilDestroyed(this.destroyRef),
    );
  }

  private handle(error: unknown): void {
    const problem = toProblem(error);
    if (problem?.status === 412) {
      this.stale.set(true);
    } else if (problem?.status === 422) {
      // El contrato señala el importe dentro del dinero (`lines[0].unitPrice.amount`); el campo es la línea.
      const errors = problem.errors?.map((e) => ({
        ...e,
        field: e.field.replace(/\.amount$/, ''),
      }));
      applyServerErrors(this.form, { ...problem, errors });
      this.focusFirstInvalid();
    }
    if (problem) {
      this.idempotencyKey = crypto.randomUUID();
    }
  }

  private load(invoice: Invoice, etag: string): void {
    this.lines.clear();
    invoice.lines.forEach((line) =>
      this.lines.push(
        this.lineGroup({
          productId: line.productId ?? null,
          description: line.description,
          quantity: toFieldNumber(line.quantity, this.i18n.current()),
          unit: line.unit,
          unitPrice: toFieldNumber(line.unitPrice.amount, this.i18n.current()),
          discount: line.discount ? toFieldNumber(line.discount, this.i18n.current()) : '',
          taxTypeId: line.taxTypeId,
        }),
      ),
    );
    this.form.patchValue({
      customerId: invoice.customer.id,
      issueDate: invoice.issueDate,
      paymentMethodId: invoice.paymentMethodId ?? '',
      withholdingTaxTypeId: invoice.withholdingTaxTypeId ?? '',
      equivalenceSurcharge: invoice.equivalenceSurcharge,
      notes: invoice.notes ?? '',
    });
    this.apply(invoice, etag);
  }

  private apply(invoice: Invoice, etag: string): void {
    this.saved.set(invoice);
    this.currentEtag = etag;
    this.stale.set(false);
    this.form.markAsPristine();
  }

  private lineGroup(line: {
    productId?: string | null;
    description?: string;
    quantity?: string;
    unit?: string;
    unitPrice?: string;
    discount?: string;
    taxTypeId?: string;
  }): LineGroup {
    return this.fb.group({
      productId: this.fb.control<string | null>(line.productId ?? null),
      description: [line.description ?? '', [Validators.required, Validators.maxLength(1000)]],
      quantity: [line.quantity ?? '1', [Validators.required, Validators.pattern(DECIMAL)]],
      unit: [line.unit ?? 'unit', Validators.required],
      unitPrice: [line.unitPrice ?? '', [Validators.required, Validators.pattern(DECIMAL)]],
      discount: [line.discount ?? '', Validators.pattern(PERCENT)],
      taxTypeId: [line.taxTypeId ?? '', Validators.required],
    });
  }

  private toInput(): InvoiceDraftInput {
    const value = this.form.getRawValue();
    return {
      customerId: value.customerId!,
      issueDate: value.issueDate,
      paymentMethodId: value.paymentMethodId || null,
      withholdingTaxTypeId: value.withholdingTaxTypeId || null,
      equivalenceSurcharge: value.equivalenceSurcharge,
      notes: value.notes.trim() || null,
      lines: value.lines.map((line) => ({
        productId: line.productId,
        description: line.description.trim(),
        quantity: toContractNumber(line.quantity),
        unit: line.unit as (typeof UNITS)[number],
        unitPrice: { amount: toContractNumber(line.unitPrice), currency: 'EUR' },
        discount: line.discount ? toContractNumber(line.discount) : null,
        taxTypeId: line.taxTypeId,
      })),
    };
  }

  private focusFirstInvalid(): void {
    afterNextRender(
      () =>
        this.document
          .querySelector<HTMLElement>(
            'form [aria-invalid="true"], form .ng-invalid.ng-touched input',
          )
          ?.focus(),
      { injector: this.injector },
    );
  }
}
