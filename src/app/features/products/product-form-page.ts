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
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Observable, catchError, map, of } from 'rxjs';

import {
  PriceListsService,
  type Product,
  type ProductInput,
  type ProductKind,
  type ProductUnit,
  ProductsService,
  TaxesService,
} from '../../api';
import {
  applyServerErrors,
  controlErrorMessage,
  setServerError,
} from '../../core/forms/server-errors';
import { handles, toProblem } from '../../core/http/http-context';
import { I18n } from '../../core/i18n/i18n';
import { formatPercent } from '../../core/i18n/format';
import { Alert } from '../../ui/alert/alert';
import { Button } from '../../ui/button/button';
import { Checkbox } from '../../ui/checkbox/checkbox';
import { Field } from '../../ui/field/field';
import { FormActions } from '../../ui/form-actions/form-actions';
import { Icon } from '../../ui/icon/icon';
import { Input } from '../../ui/input/input';
import { PageHeader } from '../../ui/page-header/page-header';
import { Panel } from '../../ui/panel/panel';
import { Select, type SelectOption } from '../../ui/select/select';
import { Textarea } from '../../ui/textarea/textarea';
import { Toasts } from '../../ui/toast/toast';

const KINDS: ProductKind[] = ['product', 'service'];
const UNITS: ProductUnit[] = ['unit', 'hour', 'day', 'month', 'kg', 'km', 'm', 'm2', 'l'];
/** Importe con coma o punto y hasta 4 decimales; se envía con punto. */
const AMOUNT = /^\d{1,15}([.,]\d{1,4})?$/;

/**
 * Alta y edición de un producto o servicio (paso 1.11). El IVA se elige entre los tipos de IVA del tenant (paso
 * 1.12): al dar de alta se propone el que esté por defecto.
 */
@Component({
  selector: 'app-product-form-page',
  imports: [
    Alert,
    Button,
    Checkbox,
    Field,
    FormActions,
    Icon,
    Input,
    PageHeader,
    Panel,
    ReactiveFormsModule,
    RouterLink,
    Select,
    Textarea,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-page-header
      [heading]="
        editing()
          ? ('products.form.editTitle' | translate: { name: loaded()?.name })
          : ('products.form.newTitle' | translate)
      "
      [back]="'products.list.title' | translate"
      backLink="/productos"
    />

    <form
      class="flex max-w-[920px] flex-col gap-10"
      [formGroup]="form"
      (ngSubmit)="save()"
      novalidate
    >
      @if (stale()) {
        <app-alert tone="warn"
          >{{ 'products.form.stale' | translate
          }}<button alertActions appButton size="sm" type="button" (click)="load()">
            <app-icon name="lucideRefreshCw" />{{ 'products.form.reload' | translate }}
          </button></app-alert
        >
      }

      <app-panel split [heading]="'products.form.sections.item' | translate">
        <div class="grid grid-cols-2 gap-x-5 gap-y-4 max-[700px]:grid-cols-1">
          <app-field [label]="'products.form.kind' | translate" [error]="errorFor('kind')" required>
            <app-select formControlName="kind" [options]="kindOptions()" />
          </app-field>
          <app-field
            [label]="'products.form.reference' | translate"
            [hint]="'products.form.referenceHelp' | translate"
            [error]="errorFor('reference')"
            required
          >
            <input appInput formControlName="reference" maxlength="30" autocomplete="off" />
          </app-field>
          <app-field
            class="col-span-2 max-[700px]:col-span-1"
            [label]="'products.form.name' | translate"
            [error]="errorFor('name')"
            required
          >
            <input appInput formControlName="name" maxlength="200" />
          </app-field>
          @if (families().length) {
            <app-field
              [label]="'products.form.family' | translate"
              [hint]="'products.form.familyHelp' | translate"
              [error]="errorFor('familyId')"
            >
              <app-select formControlName="familyId" [options]="familyOptions()" />
            </app-field>
          }
          <app-field
            class="col-span-2 max-[700px]:col-span-1"
            [label]="'products.form.description' | translate"
            [hint]="'products.form.descriptionHelp' | translate"
            [error]="errorFor('description')"
          >
            <textarea
              appTextarea
              formControlName="description"
              rows="3"
              maxlength="1000"
            ></textarea>
          </app-field>
        </div>
      </app-panel>

      <app-panel split [heading]="'products.form.pricing' | translate">
        <div class="grid grid-cols-3 gap-x-5 gap-y-4 max-[900px]:grid-cols-1">
          <app-field
            [label]="'products.form.unitPrice' | translate"
            [hint]="'products.form.unitPriceHelp' | translate"
            [error]="errorFor('unitPrice')"
            required
          >
            <input
              appInput
              numeric
              inputmode="decimal"
              formControlName="unitPrice"
              maxlength="20"
            />
          </app-field>
          <app-field [label]="'products.form.unit' | translate" [error]="errorFor('unit')" required>
            <app-select formControlName="unit" [options]="unitOptions()" />
          </app-field>
          <app-field
            [label]="'products.form.vat' | translate"
            [error]="errorFor('taxTypeId')"
            required
          >
            <app-select
              formControlName="taxTypeId"
              [options]="vatOptions()"
              [placeholder]="'products.form.vatPlaceholder' | translate"
            />
          </app-field>
          @if (editing()) {
            <app-checkbox class="col-span-full" formControlName="archived">{{
              'products.form.archived' | translate
            }}</app-checkbox>
          }
        </div>
      </app-panel>

      <app-form-actions split
        ><button appButton variant="primary" type="submit" [loading]="saving()">
          {{ 'products.form.save' | translate }}</button
        ><a appButton variant="ghost" routerLink="..">{{
          'products.form.cancel' | translate
        }}</a></app-form-actions
      >
    </form>
  `,
})
export class ProductFormPage {
  private readonly api = inject(ProductsService);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  private readonly translate = inject(TranslateService);
  private readonly i18n = inject(I18n);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly document = inject(DOCUMENT);
  private readonly fb = inject(NonNullableFormBuilder);

  /** Parámetro de la ruta; sin él, es un alta. */
  readonly productId = input<string>();
  protected readonly editing = computed(() => !!this.productId());

  protected readonly form = this.fb.group({
    kind: this.fb.control<ProductKind>('product', Validators.required),
    reference: ['', [Validators.required, Validators.maxLength(30)]],
    name: ['', [Validators.required, Validators.maxLength(200)]],
    familyId: [''],
    description: ['', Validators.maxLength(1000)],
    unitPrice: ['', [Validators.required, Validators.pattern(AMOUNT)]],
    unit: this.fb.control<ProductUnit>('unit', Validators.required),
    taxTypeId: ['', Validators.required],
    archived: [false],
  });

  protected readonly saving = signal(false);
  protected readonly stale = signal(false);
  protected readonly loaded = signal<Product | null>(null);
  private etag = '';
  private idempotencyKey = crypto.randomUUID();

  private readonly formEvents = toSignal(this.form.events);
  /** Emite cuando llegan las traducciones del catálogo (se cargan con la ruta) y en cada cambio de idioma. */
  private readonly language = toSignal(this.translate.stream('products.form.kind'));

  /** Solo los tipos de IVA (no las retenciones), con su porcentaje vigente en la etiqueta. */
  private readonly vatTypes = toSignal(
    inject(TaxesService)
      .listTaxTypes()
      .pipe(
        map((list) => list.items.filter((type) => type.kind === 'vat')),
        catchError(() => of([])),
      ),
    { initialValue: [] },
  );

  protected readonly families = toSignal(
    inject(PriceListsService)
      .listProductFamilies()
      .pipe(
        map((list) => list.items),
        catchError(() => of([])),
      ),
    { initialValue: [] },
  );
  protected readonly familyOptions = computed<SelectOption<string>[]>(() => {
    this.language();
    return [
      { value: '', label: this.translate.instant('products.form.noFamily') as string },
      ...this.families().map(({ id, name }) => ({ value: id, label: name })),
    ];
  });

  protected readonly kindOptions = computed<SelectOption<ProductKind>[]>(() => {
    this.language();
    return KINDS.map((kind) => ({
      value: kind,
      label: this.translate.instant(`products.kinds.${kind}`) as string,
    }));
  });

  protected readonly unitOptions = computed<SelectOption<ProductUnit>[]>(() => {
    this.language();
    return UNITS.map((unit) => ({
      value: unit,
      label: this.translate.instant(`products.units.${unit}`) as string,
    }));
  });

  protected readonly vatOptions = computed<SelectOption<string>[]>(() =>
    this.vatTypes().map((type) => ({
      value: type.id,
      label: type.currentRate
        ? `${type.name} (${formatPercent(type.currentRate.rate, this.i18n.current())})`
        : type.name,
    })),
  );

  constructor() {
    effect(() => {
      if (this.productId()) {
        this.load();
      }
    });
    // En un alta se propone el IVA por defecto del tenant en cuanto se conocen los tipos.
    effect(() => {
      const byDefault = this.vatTypes().find((type) => type.isDefault);
      if (!this.productId() && byDefault && !this.form.controls.taxTypeId.value) {
        this.form.controls.taxTypeId.setValue(byDefault.id);
      }
    });
  }

  protected load(): void {
    const id = this.productId();
    if (!id) {
      return;
    }
    this.api
      .getProduct(id, { observe: 'response' })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((response) => this.apply(response));
  }

  protected save(): void {
    if (this.saving()) {
      return;
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.focusFirstInvalid();
      return;
    }
    this.saving.set(true);
    const id = this.productId();
    const request: Observable<HttpResponse<Product>> = id
      ? this.api.updateProduct(
          id,
          this.toInput(),
          { 'If-Match': this.etag },
          {
            observe: 'response',
            context: handles(409, 412, 422),
          },
        )
      : this.api.createProduct(
          this.toInput(),
          { 'Idempotency-Key': this.idempotencyKey },
          {
            observe: 'response',
            context: handles(409, 422),
          },
        );
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        this.saving.set(false);
        this.toasts.success(
          this.translate.instant('products.form.saved', { name: response.body?.name ?? '' }),
        );
        void this.router.navigate(['/productos']);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        const problem = toProblem(error);
        if (problem?.status === 412) {
          this.stale.set(true);
        } else if (problem?.status === 409) {
          setServerError(this.form.controls.reference, problem.code, problem.detail);
          this.focusFirstInvalid();
        } else if (problem?.status === 422) {
          applyServerErrors(this.form, problem);
          this.focusFirstInvalid();
        }
        // Si el servidor llegó a responder, el siguiente intento es otra petición: clave nueva.
        if (problem) {
          this.idempotencyKey = crypto.randomUUID();
        }
      },
    });
  }

  protected errorFor(path: string): string | null {
    this.formEvents();
    this.language();
    return controlErrorMessage(this.form.get(path), this.translate);
  }

  private apply(response: HttpResponse<Product>): void {
    const product = response.body;
    if (!product) {
      return;
    }
    this.etag = response.headers.get('ETag') ?? '';
    this.loaded.set(product);
    this.stale.set(false);
    const amount = product.unitPrice.amount;
    this.form.reset({
      kind: product.kind,
      reference: product.reference,
      name: product.name,
      familyId: product.familyId ?? '',
      description: product.description ?? '',
      unitPrice: this.i18n.current() === 'es' ? amount.replace('.', ',') : amount,
      unit: product.unit,
      taxTypeId: product.taxTypeId,
      archived: product.archived,
    });
  }

  private toInput(): ProductInput {
    const value = this.form.getRawValue();
    return {
      kind: value.kind,
      reference: value.reference.trim(),
      name: value.name.trim(),
      familyId: value.familyId || null,
      description: value.description.trim() || null,
      unit: value.unit,
      unitPrice: { amount: value.unitPrice.trim().replace(',', '.'), currency: 'EUR' },
      taxTypeId: value.taxTypeId,
      archived: value.archived,
    };
  }

  private focusFirstInvalid(): void {
    afterNextRender(
      () => this.document.querySelector<HTMLElement>('form [aria-invalid="true"]')?.focus(),
      { injector: this.injector },
    );
  }
}
