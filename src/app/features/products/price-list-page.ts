import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import {
  FormArray,
  FormControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, forkJoin, map, of } from 'rxjs';

import {
  CompaniesService,
  type PartyRef,
  type PriceList,
  type PriceListInput,
  type PriceListRule,
  PriceListsService,
  type Product,
  ProductsService,
} from '../../api';
import { Session } from '../../core/auth/session';
import { injectConfirm } from '../../core/forms/confirm';
import { FormMessages } from '../../core/forms/form-messages';
import { FormSaver } from '../../core/forms/form-saver';
import { Actions } from '../../core/http/actions';
import { Detail } from '../../core/http/detail';
import { DetailState } from '../../core/http/detail-state';
import { handles } from '../../core/http/http-context';
import {
  injectFormatter,
  toContractNumber,
  toFieldNumber,
  toFieldQuantity,
} from '../../core/i18n/formatter';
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

const AMOUNT = /^\d{1,15}([.,]\d{1,4})?$/;
const PERCENT = /^\d{1,2}([.,]\d{1,4})?$|^100$/;

/** A qué se aplica una regla, en un solo valor: `product:<id>` o `family:<id>`. */
type Target = `product:${string}` | `family:${string}`;
type RuleMode = 'price' | 'discount';

/**
 * Una tarifa: descuento general, excepciones por producto o familia (precio fijo o descuento) y los clientes que la
 * tienen. Manda la regla más concreta: producto, familia y, si no hay ninguna, el descuento general.
 */
@Component({
  selector: 'app-price-list-page',
  imports: [
    Button,
    Combobox,
    DetailState,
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
    @if (priceListId() && !detail.loaded()) {
      <app-detail-state
        [detail]="detail"
        [heading]="'products.priceLists.title' | translate"
        backLink="/productos/tarifas"
      />
    } @else {
      <app-page-header
        [heading]="detail.value()?.name ?? ('products.priceLists.new' | translate)"
        [back]="'products.priceLists.title' | translate"
        backLink="/productos/tarifas"
      >
        @if (detail.value(); as list) {
          @if (canEdit) {
            <button
              appButton
              type="button"
              variant="ghost"
              [loading]="actions.busy() === 'delete'"
              (click)="remove(list)"
            >
              <app-icon name="lucideTrash2" />{{ 'products.priceLists.delete' | translate }}
            </button>
          }
        }
      </app-page-header>

      <form
        class="flex max-w-[920px] flex-col gap-10"
        [formGroup]="form"
        (ngSubmit)="save()"
        novalidate
      >
        <app-form-messages [saver]="saver" (reload)="detail.reload()" />

        <app-panel split [heading]="'products.priceLists.data' | translate">
          <div class="grid grid-cols-[minmax(0,1fr)_180px] gap-x-5 gap-y-4 max-[700px]:grid-cols-1">
            <app-field
              [label]="'products.priceLists.name' | translate"
              [error]="saver.errorFor('name')"
              required
            >
              <input appInput formControlName="name" maxlength="100" />
            </app-field>
            <app-field
              [label]="'products.priceLists.discountPercent' | translate"
              [error]="saver.errorFor('discount')"
            >
              <input
                appInput
                numeric
                inputmode="decimal"
                formControlName="discount"
                maxlength="8"
              />
            </app-field>
          </div>
        </app-panel>

        <app-panel
          split
          [heading]="'products.priceLists.rules' | translate"
          [description]="'products.priceLists.rulesHelp' | translate"
        >
          <div class="flex flex-col items-start gap-4">
            @if (rules.length) {
              <div class="flex w-full flex-col divide-y divide-border border-y border-border">
                @for (rule of rules.controls; track rule; let i = $index) {
                  <div
                    class="grid grid-cols-[minmax(0,1fr)_150px_110px_auto] items-start gap-2 py-3 max-[700px]:grid-cols-[minmax(0,1fr)_110px_auto]"
                    role="group"
                    [attr.aria-label]="'products.priceLists.rule' | translate: { n: i + 1 }"
                    [formGroup]="rule"
                  >
                    <app-field
                      class="max-[700px]:col-span-full"
                      labelHidden
                      [label]="'products.priceLists.target' | translate"
                      [error]="saver.errorFor('rules.' + i + '.productId')"
                    >
                      <app-combobox
                        formControlName="productId"
                        [options]="targetOptions()"
                        [label]="targetNames()[rule.value.productId ?? ''] ?? ''"
                        [placeholder]="'products.priceLists.targetPlaceholder' | translate"
                        [emptyText]="'products.priceLists.targetEmpty' | translate"
                        [toggleLabel]="'products.priceLists.targetToggle' | translate"
                        (query)="targetQuery.set($event)"
                      />
                    </app-field>
                    <app-field labelHidden [label]="'products.priceLists.mode' | translate">
                      <app-select formControlName="mode" [options]="modeOptions()" />
                    </app-field>
                    <app-field
                      labelHidden
                      [label]="'products.priceLists.modes.' + rule.value.mode | translate"
                      [error]="saver.errorFor('rules.' + i + '.amount')"
                    >
                      <input
                        appInput
                        numeric
                        inputmode="decimal"
                        formControlName="amount"
                        maxlength="20"
                      />
                    </app-field>
                    @if (canEdit) {
                      <button
                        appButton
                        type="button"
                        variant="ghost"
                        iconOnly
                        [attr.aria-label]="
                          'products.priceLists.removeRule' | translate: { n: i + 1 }
                        "
                        (click)="rules.removeAt(i)"
                      >
                        <app-icon name="lucideTrash2" />
                      </button>
                    }
                  </div>
                }
              </div>
            }
            @if (canEdit) {
              <button appButton type="button" (click)="addRule()">
                <app-icon name="lucidePlus" />{{ 'products.priceLists.addRule' | translate }}
              </button>
            }
          </div>
        </app-panel>

        <app-panel
          split
          [heading]="'products.priceLists.customers' | translate"
          [description]="'products.priceLists.customersHelp' | translate"
        >
          <div class="flex flex-col gap-4">
            @if (canEdit) {
              <app-field
                class="max-w-[420px]"
                [label]="'products.priceLists.addCustomer' | translate"
              >
                <app-combobox
                  [formControl]="customerPicker"
                  [options]="customerOptions()"
                  [placeholder]="'common.company.placeholder' | translate"
                  [emptyText]="'common.company.empty' | translate"
                  [toggleLabel]="'common.company.toggle' | translate"
                  (query)="customerQuery.set($event)"
                  (picked)="addCustomer($event)"
                />
              </app-field>
            }
            @if (customers().length) {
              <ul class="flex flex-col divide-y divide-border border-y border-border">
                @for (customer of customers(); track customer.id) {
                  <li class="flex items-center justify-between gap-4 py-1.5">
                    <span class="font-medium">{{ customer.name }}</span>
                    @if (canEdit) {
                      <button
                        appButton
                        type="button"
                        variant="ghost"
                        size="sm"
                        iconOnly
                        [attr.aria-label]="
                          'products.priceLists.removeCustomer' | translate: { name: customer.name }
                        "
                        (click)="removeCustomer(customer.id)"
                      >
                        <app-icon name="lucideX" />
                      </button>
                    }
                  </li>
                }
              </ul>
            } @else {
              <p class="text-text-2">{{ 'products.priceLists.noCustomers' | translate }}</p>
            }
          </div>
        </app-panel>

        @if (canEdit) {
          <app-form-actions split>
            <button appButton variant="primary" type="submit" [loading]="saver.saving()">
              {{ 'products.priceLists.save' | translate }}
            </button>
            <a appButton variant="ghost" routerLink="/productos/tarifas">{{
              'common.cancel' | translate
            }}</a>
          </app-form-actions>
        }
      </form>
    }
  `,
})
export class PriceListPage {
  readonly priceListId = input<string>();

  private readonly api = inject(PriceListsService);
  private readonly products = inject(ProductsService);
  private readonly companies = inject(CompaniesService);
  private readonly confirm = injectConfirm();
  private readonly format = injectFormatter();
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  private readonly translate = inject(TranslateService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly language = toSignal(this.translate.stream('products.priceLists.modes.price'));
  protected readonly canEdit = inject(Session).can('product:edit');
  protected readonly actions = new Actions<'delete'>();

  protected readonly detail = new Detail<PriceList>(this.priceListId, (id) =>
    this.api.getPriceList(id, { observe: 'response', context: handles(404) }),
  );

  protected readonly rules = new FormArray<ReturnType<PriceListPage['ruleGroup']>>([]);
  protected readonly form = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(100)]],
    discount: ['', Validators.pattern(PERCENT)],
    rules: this.rules,
  });
  protected readonly saver = new FormSaver(this.form, { 'price_list.name.duplicate': 'name' });

  protected readonly customers = signal<PartyRef[]>([]);
  protected readonly customerPicker = new FormControl<string | null>(null);
  protected readonly customerQuery = signal('');
  private readonly customerResults = rxResource({
    params: () => this.customerQuery(),
    stream: ({ params }) =>
      this.companies.listCompanies({ q: params || undefined, limit: 25 }).pipe(
        map((page) => page.items.filter((company) => company.isCustomer)),
        catchError(() => of([])),
      ),
  });
  protected readonly customerOptions = computed<ComboboxOption[]>(() => {
    const chosen = new Set(this.customers().map((customer) => customer.id));
    return (this.customerResults.value() ?? [])
      .filter((company) => !chosen.has(company.id))
      .map((company) => ({ value: company.id, label: company.name, detail: company.taxId }));
  });

  protected readonly targetQuery = signal('');
  private readonly families = toSignal(
    this.api.listProductFamilies().pipe(
      map((list) => list.items),
      catchError(() => of([])),
    ),
    { initialValue: [] },
  );
  private readonly productResults = rxResource({
    params: () => this.targetQuery(),
    stream: ({ params }) =>
      this.products.listProducts({ q: params || undefined, limit: 10 }).pipe(
        map((page) => page.items),
        catchError(() => of([] as Product[])),
      ),
  });
  /** Las familias que casan con lo escrito, primero; después, los productos. */
  protected readonly targetOptions = computed<ComboboxOption<Target>[]>(() => {
    this.language();
    const query = this.targetQuery().trim().toLowerCase();
    return [
      ...this.families()
        .filter((family) => family.name.toLowerCase().includes(query))
        .map((family) => ({
          value: `family:${family.id}` as const,
          label: family.name,
          detail: this.translate.instant('products.priceLists.family') as string,
        })),
      ...(this.productResults.value() ?? []).map((product) => ({
        value: `product:${product.id}` as const,
        label: product.name,
        detail: `${product.reference} · ${this.format.money(product.unitPrice)}`,
      })),
    ];
  });

  /** Nombres de los productos de las reglas guardadas: la tarifa solo trae sus ids. */
  private readonly ruleProducts = rxResource({
    params: () =>
      this.detail
        .value()
        ?.rules.map((rule) => rule.productId)
        .filter((id) => !!id) as string[] | undefined,
    stream: ({ params: ids }) =>
      ids.length ? forkJoin(ids.map((id) => this.products.getProduct(id))) : of([] as Product[]),
  });
  protected readonly targetNames = computed<Record<string, string>>(() =>
    Object.fromEntries([
      ...this.families().map((family) => [`family:${family.id}`, family.name]),
      ...(this.ruleProducts.hasValue() ? this.ruleProducts.value() : []).map((product) => [
        `product:${product.id}`,
        product.name,
      ]),
    ]),
  );

  protected readonly modeOptions = computed<SelectOption<RuleMode>[]>(() => {
    this.language();
    return (['price', 'discount'] as const).map((value) => ({
      value,
      label: this.translate.instant(`products.priceLists.modes.${value}`) as string,
    }));
  });

  constructor() {
    if (!this.canEdit) {
      this.form.disable();
    }
    effect(() => {
      const list = this.detail.value();
      if (list) {
        untracked(() => this.load(list));
      }
    });
  }

  protected addRule(): void {
    this.rules.push(this.ruleGroup());
  }

  protected addCustomer(option: ComboboxOption): void {
    this.customers.update((customers) => [...customers, { id: option.value, name: option.label }]);
    // Al terminar el combobox de escribir lo elegido, se vacía para el siguiente.
    setTimeout(() => {
      this.customerPicker.reset();
      this.customerQuery.set('');
    });
  }

  protected removeCustomer(id: string): void {
    this.customers.update((customers) => customers.filter((customer) => customer.id !== id));
  }

  protected save(): void {
    const current = this.detail.loaded();
    this.saver.submit(
      (key) =>
        current
          ? this.api.updatePriceList(
              current.value.id,
              this.toInput(),
              { 'If-Match': current.etag },
              { context: handles(409, 412, 422) },
            )
          : this.api.createPriceList(
              this.toInput(),
              { 'Idempotency-Key': key },
              { context: handles(409, 422) },
            ),
      (list) => {
        this.toasts.success(
          this.translate.instant('products.priceLists.saved', { name: list.name }),
        );
        void this.router.navigate(['/productos/tarifas']);
      },
    );
  }

  protected remove(list: PriceList): void {
    const params = { name: list.name };
    this.confirm('products.priceLists.delete', params).subscribe(() =>
      this.actions.run('delete', this.api.deletePriceList(list.id), () => {
        this.toasts.success(this.translate.instant('products.priceLists.deleted', params));
        void this.router.navigate(['/productos/tarifas']);
      }),
    );
  }

  private load(list: PriceList): void {
    const language = this.format.language();
    this.form.patchValue({
      name: list.name,
      discount: list.discount ? toFieldQuantity(list.discount, language) : '',
    });
    this.rules.clear();
    list.rules.forEach((rule) => this.rules.push(this.ruleGroup(rule)));
    if (!this.canEdit) {
      this.rules.disable();
    }
    this.customers.set(list.customers);
    this.saver.stale.set(false);
  }

  private ruleGroup(rule?: PriceListRule) {
    const language = this.format.language();
    const target =
      rule &&
      ((rule.productId ? `product:${rule.productId}` : `family:${rule.familyId}`) as Target);
    const mode: RuleMode = rule?.discount ? 'discount' : 'price';
    const group = this.fb.group({
      // Se llama como el campo del contrato para que un error del servidor caiga aquí.
      productId: this.fb.control<Target | null>(target ?? null, Validators.required),
      mode: this.fb.control<RuleMode>(mode),
      amount: [
        rule?.discount
          ? toFieldQuantity(rule.discount, language)
          : rule?.unitPrice
            ? toFieldNumber(rule.unitPrice.amount, language)
            : '',
        [Validators.required, Validators.pattern(AMOUNT)],
      ],
    });
    group.controls.mode.valueChanges.subscribe((next) => {
      group.controls.amount.setValidators([
        Validators.required,
        Validators.pattern(next === 'price' ? AMOUNT : PERCENT),
      ]);
      group.controls.amount.reset('');
    });
    return group;
  }

  private toInput(): PriceListInput {
    const value = this.form.getRawValue();
    return {
      name: value.name.trim(),
      discount: value.discount ? toContractNumber(value.discount) : null,
      rules: value.rules.map(({ productId: target, mode, amount }) => {
        const [kind, id] = target!.split(':') as ['product' | 'family', string];
        return {
          productId: kind === 'product' ? id : null,
          familyId: kind === 'family' ? id : null,
          unitPrice:
            mode === 'price' ? { amount: toContractNumber(amount), currency: 'EUR' } : null,
          discount: mode === 'discount' ? toContractNumber(amount) : null,
        };
      }),
      customerIds: this.customers().map((customer) => customer.id),
    };
  }
}
