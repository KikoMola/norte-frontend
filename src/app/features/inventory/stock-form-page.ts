import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, map, of } from 'rxjs';

import { type StockItem, type StockLineInput, StockService, WarehousesService } from '../../api';
import { DateField, ISO_DATE } from '../../core/forms/date-field';
import { FormMessages } from '../../core/forms/form-messages';
import { FormSaver } from '../../core/forms/form-saver';
import { handles } from '../../core/http/http-context';
import { toContractNumber, todayIso } from '../../core/i18n/formatter';
import { Button } from '../../ui/button/button';
import { Combobox, type ComboboxOption } from '../../ui/combobox/combobox';
import { Field } from '../../ui/field/field';
import { FormActions } from '../../ui/form-actions/form-actions';
import { Icon } from '../../ui/icon/icon';
import { Input } from '../../ui/input/input';
import { PageHeader } from '../../ui/page-header/page-header';
import { Panel } from '../../ui/panel/panel';
import { Select, type SelectOption } from '../../ui/select/select';
import { Toasts } from '../../ui/toast/toast';
import { injectQuantity } from './inventory-format';

const QUANTITY = /^\d{1,12}([.,]\d{1,3})?$/;

/**
 * Recuento (cuánto hay de verdad en un almacén) o traspaso (cuánto se lleva de uno a otro), según `mode`, que viene de
 * la ruta. Bajo cada cantidad se ve lo que consta ahora en el almacén.
 */
@Component({
  selector: 'app-stock-form-page',
  imports: [
    Button,
    Combobox,
    DateField,
    Field,
    FormActions,
    FormMessages,
    Icon,
    Input,
    PageHeader,
    Panel,
    ReactiveFormsModule,
    RouterLink,
    Select,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @let texts = 'inventory.' + mode() + '.';
    <app-page-header
      [heading]="texts + 'title' | translate"
      [back]="'inventory.stock.title' | translate"
      backLink="/inventario"
    />
    <form
      class="flex max-w-[920px] flex-col gap-10"
      [formGroup]="form"
      (ngSubmit)="save()"
      novalidate
    >
      <app-form-messages [saver]="saver" />
      <app-panel split [heading]="texts + 'where' | translate">
        <div class="grid grid-cols-2 gap-x-5 gap-y-4 max-[700px]:grid-cols-1">
          <app-field
            [label]="texts + 'warehouse' | translate"
            [error]="saver.errorFor('warehouseId')"
            required
          >
            <app-select formControlName="warehouseId" [options]="warehouseOptions()" />
          </app-field>
          @if (mode() === 'transfer') {
            <app-field
              [label]="'inventory.transfer.toWarehouse' | translate"
              [error]="saver.errorFor('toWarehouseId')"
              required
            >
              <app-select formControlName="toWarehouseId" [options]="warehouseOptions()" />
            </app-field>
          }
          <app-date-field
            [control]="form.controls.date"
            [label]="'inventory.movements.date' | translate"
            [error]="saver.errorFor('date')"
            required
          />
          <app-field
            class="col-span-full"
            [label]="'inventory.form.note' | translate"
            [error]="saver.errorFor('note')"
          >
            <input appInput formControlName="note" maxlength="200" />
          </app-field>
        </div>
      </app-panel>

      <app-panel
        split
        [heading]="'inventory.form.products' | translate"
        [description]="texts + 'help' | translate"
      >
        <div class="flex flex-col gap-4">
          @for (line of form.controls.lines.controls; track line; let i = $index) {
            <fieldset
              class="grid grid-cols-[minmax(0,1fr)_140px_40px] items-start gap-x-3 gap-y-3 border-b border-border pb-4 max-[700px]:grid-cols-[minmax(0,1fr)_40px]"
              [formGroup]="line"
            >
              <legend class="sr-only">
                {{ 'inventory.form.line' | translate: { n: i + 1 } }}
              </legend>
              <app-field
                class="max-[700px]:col-span-full"
                [label]="'inventory.stock.product' | translate"
                [error]="saver.errorFor('lines.' + i + '.productId')"
                required
              >
                <app-combobox
                  formControlName="productId"
                  [options]="productOptions()"
                  [placeholder]="'inventory.stock.search' | translate"
                  [emptyText]="'inventory.form.noProducts' | translate"
                  [toggleLabel]="'inventory.form.showProducts' | translate"
                  (query)="query.set($event)"
                  (picked)="look($event.value)"
                />
              </app-field>
              <app-field
                [label]="texts + 'quantity' | translate"
                [hint]="hintFor(line.controls.productId.value)"
                [error]="saver.errorFor('lines.' + i + '.quantity')"
                required
              >
                <input appInput numeric inputmode="decimal" formControlName="quantity" />
              </app-field>
              <button
                appButton
                iconOnly
                type="button"
                variant="ghost"
                class="mt-[26px]"
                [disabled]="form.controls.lines.length <= 1"
                [attr.aria-label]="'inventory.form.removeLine' | translate: { n: i + 1 }"
                (click)="form.controls.lines.removeAt(i)"
              >
                <app-icon name="lucideTrash2" />
              </button>
            </fieldset>
          }
          <button
            appButton
            type="button"
            class="self-start"
            (click)="form.controls.lines.push(newLine())"
          >
            <app-icon name="lucidePlus" />{{ 'inventory.form.addLine' | translate }}
          </button>
        </div>
      </app-panel>

      <app-form-actions split>
        <button appButton variant="primary" type="submit" [loading]="saver.saving()">
          {{ texts + 'save' | translate }}
        </button>
        <a appButton variant="ghost" routerLink="/inventario">{{ 'common.cancel' | translate }}</a>
      </app-form-actions>
    </form>
  `,
})
export class StockFormPage {
  readonly mode = input.required<'adjustment' | 'transfer'>();

  private readonly api = inject(StockService);
  private readonly warehousesApi = inject(WarehousesService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  private readonly translate = inject(TranslateService);
  private readonly quantity = injectQuantity();

  protected readonly form = this.fb.group({
    warehouseId: ['', Validators.required],
    toWarehouseId: ['', Validators.required],
    date: [todayIso(), [Validators.required, Validators.pattern(ISO_DATE)]],
    note: ['', Validators.maxLength(200)],
    lines: this.fb.array([this.newLine()]),
  });
  protected readonly saver = new FormSaver(this.form);
  private readonly warehouseId = toSignal(this.form.controls.warehouseId.valueChanges, {
    initialValue: '',
  });

  private readonly warehouses = rxResource({
    stream: () =>
      this.warehousesApi
        .listWarehouses()
        .pipe(map((list) => list.items.filter((warehouse) => !warehouse.archived))),
  });
  protected readonly warehouseOptions = computed<SelectOption<string>[]>(() =>
    (this.warehouses.hasValue() ? this.warehouses.value() : []).map(({ id, name }) => ({
      value: id,
      label: name,
    })),
  );

  protected readonly query = signal('');
  private readonly products = rxResource({
    params: () => this.query(),
    stream: ({ params }) =>
      this.api.listStock({ q: params || undefined, limit: 20 }).pipe(
        map((stock) => stock.items),
        catchError(() => of([] as StockItem[])),
      ),
  });
  protected readonly productOptions = computed<ComboboxOption[]>(() =>
    (this.products.value() ?? []).map(({ product }) => ({
      value: product.id,
      label: product.name,
      detail: product.reference,
    })),
  );

  /** Lo que consta de cada producto elegido, por almacén. */
  private readonly known = signal<
    Readonly<Record<string, { unit: StockItem['product']['unit']; onHand: Record<string, string> }>>
  >({});

  constructor() {
    effect(() => {
      const list = this.warehouses.hasValue() ? this.warehouses.value() : [];
      const { warehouseId, toWarehouseId } = this.form.controls;
      if (list.length && !warehouseId.value) {
        const main = list.find((warehouse) => warehouse.isDefault) ?? list[0];
        warehouseId.setValue(main.id);
        // Con dos almacenes, el otro es el único destino posible.
        toWarehouseId.setValue(
          list.length === 2 ? list.find((warehouse) => warehouse !== main)!.id : '',
        );
      }
      if (this.mode() === 'adjustment') {
        toWarehouseId.disable();
      }
    });
  }

  protected look(productId: string): void {
    this.api
      .getProductStock(productId)
      .pipe(
        map(({ stock, warehouses }) => ({
          unit: stock.product.unit,
          onHand: Object.fromEntries(warehouses.map((row) => [row.warehouse.id, row.onHand])),
        })),
        // La pista es una ayuda: si falla, no se pone.
        catchError(() => of(null)),
      )
      .subscribe((found) => {
        if (found) {
          this.known.update((known) => ({ ...known, [productId]: found }));
        }
      });
  }

  protected hintFor(productId: string | null): string {
    const found = this.known()[productId ?? ''];
    return found
      ? (this.translate.instant('inventory.form.now', {
          quantity: this.quantity(found.onHand[this.warehouseId()] ?? '0', found.unit),
        }) as string)
      : '';
  }

  protected newLine() {
    return this.fb.group({
      productId: this.fb.control<string | null>(null, Validators.required),
      quantity: ['', [Validators.required, Validators.pattern(QUANTITY)]],
    });
  }

  protected save(): void {
    const { warehouseId, toWarehouseId, date, note, lines } = this.form.getRawValue();
    const common = {
      date,
      note: note.trim() || null,
      lines: lines.map((line): StockLineInput => ({
        productId: line.productId!,
        quantity: toContractNumber(line.quantity),
      })),
    };
    const options = { context: handles(409, 422) };
    this.saver.submit(
      (key) =>
        this.mode() === 'adjustment'
          ? this.api.adjustStock({ warehouseId, ...common }, { 'Idempotency-Key': key }, options)
          : this.api.transferStock(
              { fromWarehouseId: warehouseId, toWarehouseId, ...common },
              { 'Idempotency-Key': key },
              options,
            ),
      ({ items }) => {
        this.toasts.success(
          this.translate.instant(
            items.length ? `inventory.${this.mode()}.saved` : 'inventory.adjustment.same',
          ),
        );
        void this.router.navigate(['/inventario']);
      },
    );
  }
}
