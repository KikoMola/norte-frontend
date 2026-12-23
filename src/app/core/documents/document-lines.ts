import { type Signal, computed, inject, signal, untracked } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { FormArray, NonNullableFormBuilder, Validators } from '@angular/forms';
import { TranslateService } from '@ngx-translate/core';
import { catchError, map, of } from 'rxjs';

import {
  type DocumentLineInput,
  type Money,
  PriceListsService,
  type Product,
  type ProductUnit,
  ProductsService,
  type TaxType,
  TaxesService,
} from '../../api';
import type { ComboboxOption } from '../../ui/combobox/combobox';
import type { LineGroup } from '../../ui/line-editor/line-editor';
import type { SelectOption } from '../../ui/select/select';
import {
  injectFormatter,
  toContractNumber,
  toFieldNumber,
  toFieldQuantity,
} from '../i18n/formatter';
import { UNITS } from './document-format';

const DECIMAL = /^-?\d{1,15}([.,]\d{1,4})?$/;
const PERCENT = /^\d{1,3}([.,]\d{1,4})?$/;

export interface DocumentLinesOptions {
  /** En ventas, el cliente: el precio de cada producto sale de su tarifa. */
  customerId?: () => string | null;
  /** En compras el precio lo pone el proveedor: no se propone el de venta. */
  purchase?: boolean;
}

/**
 * Las líneas de un documento (presupuesto, pedido, factura…): el FormArray y lo que hace falta para rellenarlo, es
 * decir, búsqueda de productos, impuestos y unidades. Se crea en un contexto de inyección, se mete en el formulario
 * (`lines: this.documentLines.lines`) y se pinta con app-document-lines.
 */
export class DocumentLines {
  readonly lines = new FormArray<LineGroup>([]);
  readonly productQuery = signal('');
  /** Base que calculó el servidor para cada línea; vacía en cuanto se cambia algo, porque deja de valer. */
  private readonly savedBases = signal<readonly (Money | undefined)[]>([]);

  private readonly fb = inject(NonNullableFormBuilder);
  private readonly products = inject(ProductsService);
  private readonly prices = inject(PriceListsService);
  private readonly translate = inject(TranslateService);
  private readonly format = injectFormatter();
  private readonly language = toSignal(this.translate.stream('documents.units.unit'));

  private readonly events = toSignal(this.lines.events);
  readonly bases = computed(() => {
    this.events();
    return this.lines.dirty
      ? []
      : this.savedBases().map((base) => (base ? this.format.money(base) : null));
  });

  readonly taxTypes: Signal<TaxType[]> = toSignal(
    inject(TaxesService)
      .listTaxTypes()
      .pipe(
        map((list) => list.items),
        catchError(() => of([])),
      ),
    { initialValue: [] },
  );
  private readonly defaultVat = computed(() =>
    this.taxTypes().find((type) => type.kind === 'vat' && type.isDefault),
  );
  /** Ya se conocen los impuestos: una línea nueva nace con su IVA. */
  readonly ready = computed(() => !!this.defaultVat());

  private readonly results = rxResource({
    params: () => this.productQuery(),
    stream: ({ params }) =>
      this.products.listProducts({ q: params || undefined, limit: 10 }).pipe(
        map((page) => page.items),
        catchError(() => of([] as Product[])),
      ),
  });
  readonly productOptions = computed<ComboboxOption[]>(() =>
    (this.results.value() ?? []).map((product) => ({
      value: product.id,
      label: product.name,
      detail: this.options.purchase
        ? product.reference
        : `${product.reference} · ${this.format.money(product.unitPrice)}`,
    })),
  );

  readonly vatOptions = computed<SelectOption<string>[]>(() =>
    this.taxTypes()
      .filter((type) => type.kind === 'vat')
      .map((type) => ({
        value: type.id,
        label: type.currentRate ? this.format.percent(type.currentRate.rate) : type.name,
      })),
  );
  readonly withholdingOptions = computed<SelectOption<string>[]>(() => {
    this.language();
    return [
      { value: '', label: this.translate.instant('documents.noWithholding') as string },
      ...this.taxTypes()
        .filter((type) => type.kind === 'withholding')
        .map((type) => ({
          value: type.id,
          label: type.currentRate
            ? `${type.name} (${this.format.percent(type.currentRate.rate)})`
            : type.name,
        })),
    ];
  });
  readonly unitOptions = computed<SelectOption<string>[]>(() => {
    this.language();
    return UNITS.map((unit) => ({
      value: unit,
      label: this.translate.instant(`documents.units.${unit}`) as string,
    }));
  });

  constructor(private readonly options: DocumentLinesOptions = {}) {}

  add(): void {
    this.lines.push(this.group({ taxTypeId: this.defaultVat()?.id ?? '' }));
    this.lines.markAsDirty();
  }

  remove(index: number): void {
    this.lines.removeAt(index);
    this.lines.markAsDirty();
  }

  /** Al elegir un producto, la línea toma su descripción, unidad e IVA, y el precio del catálogo o de la tarifa. */
  fill(index: number, productId: string): void {
    const product = this.results.value()?.find((candidate) => candidate.id === productId);
    const line = this.lines.at(index);
    if (!product || !line) {
      return;
    }
    const language = this.format.language();
    line.patchValue({
      productId: product.id,
      description: product.description ? `${product.name}\n${product.description}` : product.name,
      unit: product.unit,
      unitPrice: this.options.purchase ? '' : toFieldNumber(product.unitPrice.amount, language),
      discount: '',
      taxTypeId: product.taxTypeId,
    });
    line.markAsDirty();
    const customerId = this.options.customerId?.();
    if (!customerId) {
      return;
    }
    this.prices.getProductPrice(product.id, { customerId }).subscribe((price) => {
      // Puede haber cambiado de producto o corregido el precio mientras llegaba la respuesta.
      if (
        price.priceListId &&
        line.controls.productId.value === product.id &&
        line.controls.unitPrice.value === toFieldNumber(product.unitPrice.amount, language)
      ) {
        line.patchValue({
          unitPrice: toFieldNumber(price.unitPrice.amount, language),
          discount: price.discount ? toFieldQuantity(price.discount, language) : '',
        });
      }
    });
  }

  load(lines: readonly (DocumentLineInput & { base?: Money })[]): void {
    // Sin seguir el idioma: cambiarlo a media edición no puede volver a cargar las líneas.
    const language = untracked(this.format.language);
    this.lines.clear();
    lines.forEach((line) =>
      this.lines.push(
        this.group({
          productId: line.productId ?? null,
          description: line.description,
          quantity: toFieldQuantity(line.quantity, language),
          unit: line.unit,
          unitPrice: toFieldNumber(line.unitPrice.amount, language),
          discount: Number(line.discount) ? toFieldQuantity(line.discount!, language) : '',
          taxTypeId: line.taxTypeId,
        }),
      ),
    );
    this.savedBases.set(lines.map((line) => line.base));
    this.lines.markAsPristine();
  }

  toInput(): DocumentLineInput[] {
    return this.lines.getRawValue().map((line) => ({
      productId: line.productId,
      description: line.description.trim(),
      quantity: toContractNumber(line.quantity),
      unit: line.unit as ProductUnit,
      unitPrice: { amount: toContractNumber(line.unitPrice), currency: 'EUR' },
      discount: line.discount ? toContractNumber(line.discount) : null,
      taxTypeId: line.taxTypeId,
    }));
  }

  private group(line: Partial<Record<keyof LineGroup['controls'], string | null>>): LineGroup {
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
}
