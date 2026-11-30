import { DOCUMENT } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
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
import { catchError, debounceTime, distinctUntilChanged, map, merge, of, switchMap } from 'rxjs';

import {
  type Company,
  type CompanyDuplicateList,
  type CompanyUpdate,
  CompaniesService,
  PaymentMethodsService,
} from '../../api';
import {
  applyServerErrors,
  controlErrorMessage,
  setServerError,
} from '../../core/forms/server-errors';
import { handles, toProblem } from '../../core/http/http-context';
import { I18n } from '../../core/i18n/i18n';
import { countryName } from '../../core/i18n/format';
import { normalizeTaxId } from '../../core/validation/tax-id';
import { Button } from '../../ui/button/button';
import { Field } from '../../ui/field/field';
import { Icon } from '../../ui/icon/icon';
import { Input } from '../../ui/input/input';
import { PageHeader } from '../../ui/page-header/page-header';
import { Panel } from '../../ui/panel/panel';
import { Select, type SelectOption } from '../../ui/select/select';
import { Toasts } from '../../ui/toast/toast';

const COUNTRIES = [
  'ES',
  'PT',
  'FR',
  'AD',
  'DE',
  'IT',
  'NL',
  'BE',
  'LU',
  'IE',
  'AT',
  'DK',
  'SE',
  'FI',
  'PL',
  'CZ',
  'SK',
  'HU',
  'SI',
  'HR',
  'RO',
  'BG',
  'GR',
  'CY',
  'MT',
  'EE',
  'LV',
  'LT',
  'GB',
  'CH',
  'NO',
  'MA',
  'US',
  'MX',
  'AR',
  'CO',
  'CL',
  'PE',
];
/** Importe en euros con coma o punto decimal, sin separador de miles: «10000», «10000,50». */
const AMOUNT = /^\d{1,15}([.,]\d{1,4})?$/;

type Duplicate = CompanyDuplicateList['items'][number];

/**
 * Alta y edición de empresa (pasos 0.29 y 1.10). La validación que manda es la del servidor: sus 422 se pintan junto a
 * cada campo y el 409 de NIF duplicado, en el campo NIF. Mientras se escribe el nombre o el NIF se avisa de empresas
 * que podrían ser la misma. Editar manda If-Match: si otra persona guardó antes, se avisa en lugar de pisar.
 */
@Component({
  selector: 'app-company-form-page',
  imports: [
    Button,
    Field,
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
    <app-page-header
      [heading]="
        editing()
          ? ('companies.form.editTitle' | translate: { name: loaded()?.name })
          : ('companies.form.newTitle' | translate)
      "
      [breadcrumb]="'companies.new.breadcrumb' | translate"
    />

    @if (editing() && loadFailed()) {
      <div class="flex flex-col items-start gap-3 rounded-lg border border-border p-5" role="alert">
        <p>{{ 'companies.detail.loadError' | translate }}</p>
        <a appButton variant="ghost" size="sm" routerLink="/empresas">
          <app-icon name="lucideChevronLeft" />{{ 'companies.detail.back' | translate }}
        </a>
      </div>
    } @else {
      <form
        class="flex max-w-[880px] flex-col gap-6"
        [formGroup]="form"
        (ngSubmit)="submit()"
        novalidate
      >
        @if (stale()) {
          <div
            class="flex flex-wrap items-center justify-between gap-3 rounded-r border border-warn bg-warn-bg px-4 py-3"
            role="alert"
          >
            <span>{{ 'companies.form.stale' | translate }}</span>
            <button appButton size="sm" type="button" (click)="load()">
              <app-icon name="lucideRefreshCw" />{{ 'companies.form.reload' | translate }}
            </button>
          </div>
        }

        @if (duplicates().length > 0) {
          <div class="rounded-r border border-warn bg-warn-bg px-4 py-3" role="status">
            <p class="font-medium">{{ 'companies.form.duplicates.title' | translate }}</p>
            <ul class="mt-1 flex flex-col gap-0.5">
              @for (duplicate of duplicates(); track duplicate.company.id) {
                <li>
                  <a [routerLink]="['/empresas', duplicate.company.id]">{{
                    duplicate.company.name
                  }}</a>
                  <span class="num text-text-2"> · {{ duplicate.company.taxId }} · </span>
                  <span class="text-text-2">{{
                    'companies.form.duplicates.' + duplicate.reason | translate
                  }}</span>
                </li>
              }
            </ul>
          </div>
        }

        <app-panel [heading]="'companies.form.fiscal' | translate">
          <div class="grid grid-cols-2 gap-x-5 gap-y-4 max-[900px]:grid-cols-1">
            <app-field
              class="col-span-2 max-[900px]:col-span-1"
              [label]="'companies.new.name' | translate"
              [hint]="'companies.new.nameHelp' | translate"
              [error]="errorFor('name')"
              required
            >
              <input appInput formControlName="name" autocomplete="organization" maxlength="200" />
            </app-field>
            <app-field
              [label]="'companies.form.tradeName' | translate"
              [hint]="'companies.form.tradeNameHelp' | translate"
              [error]="errorFor('tradeName')"
            >
              <input appInput formControlName="tradeName" maxlength="200" />
            </app-field>
            <app-field
              [label]="'companies.new.taxId' | translate"
              [hint]="'companies.new.taxIdHelp' | translate"
              [error]="errorFor('taxId')"
              required
            >
              <input
                appInput
                formControlName="taxId"
                autocomplete="off"
                spellcheck="false"
                class="uppercase"
                maxlength="15"
                [placeholder]="'companies.new.taxIdPlaceholder' | translate"
              />
            </app-field>
            <fieldset class="col-span-2 flex flex-col gap-2 max-[900px]:col-span-1">
              <legend class="mb-1.5 text-small font-medium">
                {{ 'companies.form.kind' | translate }}
              </legend>
              <div class="flex flex-wrap gap-5">
                <label class="flex min-h-11 cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    class="size-4 accent-accent"
                    formControlName="isCustomer"
                  />
                  {{ 'companies.form.isCustomer' | translate }}
                </label>
                <label class="flex min-h-11 cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    class="size-4 accent-accent"
                    formControlName="isSupplier"
                  />
                  {{ 'companies.form.isSupplier' | translate }}
                </label>
              </div>
              <p
                class="text-small"
                [class.text-err]="kindError()"
                [class.text-text-2]="!kindError()"
                role="status"
              >
                {{ kindError() ?? ('companies.form.kindHelp' | translate) }}
              </p>
            </fieldset>
          </div>
        </app-panel>

        <app-panel [heading]="'companies.form.address' | translate">
          <div
            class="grid grid-cols-2 gap-x-5 gap-y-4 max-[900px]:grid-cols-1"
            formGroupName="address"
          >
            <app-field
              class="col-span-2 max-[900px]:col-span-1"
              [label]="'companies.form.line1' | translate"
              [error]="errorFor('address.line1')"
            >
              <input
                appInput
                formControlName="line1"
                autocomplete="address-line1"
                maxlength="200"
              />
            </app-field>
            <app-field
              class="col-span-2 max-[900px]:col-span-1"
              [label]="'companies.form.line2' | translate"
              [error]="errorFor('address.line2')"
            >
              <input
                appInput
                formControlName="line2"
                autocomplete="address-line2"
                maxlength="200"
              />
            </app-field>
            <app-field
              [label]="'companies.form.postalCode' | translate"
              [error]="errorFor('address.postalCode')"
            >
              <input
                appInput
                formControlName="postalCode"
                autocomplete="postal-code"
                inputmode="numeric"
                maxlength="20"
              />
            </app-field>
            <app-field
              [label]="'companies.form.city' | translate"
              [error]="errorFor('address.city')"
            >
              <input
                appInput
                formControlName="city"
                autocomplete="address-level2"
                maxlength="100"
              />
            </app-field>
            <app-field
              [label]="'companies.form.province' | translate"
              [error]="errorFor('address.province')"
            >
              <input
                appInput
                formControlName="province"
                autocomplete="address-level1"
                maxlength="100"
              />
            </app-field>
            <app-field
              [label]="'companies.form.country' | translate"
              [error]="errorFor('address.country')"
              required
            >
              <app-select formControlName="country" [options]="countryOptions()" />
            </app-field>
          </div>
        </app-panel>

        <app-panel [heading]="'companies.form.contact' | translate">
          <div class="grid grid-cols-2 gap-x-5 gap-y-4 max-[900px]:grid-cols-1">
            <app-field
              class="col-span-2 max-[900px]:col-span-1"
              [label]="'companies.form.email' | translate"
              [error]="errorFor('email')"
            >
              <input
                appInput
                type="email"
                formControlName="email"
                autocomplete="email"
                maxlength="254"
              />
            </app-field>
            <app-field [label]="'companies.form.phone' | translate" [error]="errorFor('phone')">
              <input
                appInput
                type="tel"
                formControlName="phone"
                autocomplete="tel"
                maxlength="30"
              />
            </app-field>
            <app-field [label]="'companies.form.website' | translate" [error]="errorFor('website')">
              <input
                appInput
                type="url"
                formControlName="website"
                autocomplete="url"
                maxlength="200"
              />
            </app-field>
            <app-field
              [label]="'companies.form.creditLimit' | translate"
              [hint]="'companies.form.creditLimitHelp' | translate"
              [error]="errorFor('creditLimit')"
            >
              <input
                appInput
                numeric
                formControlName="creditLimit"
                inputmode="decimal"
                maxlength="20"
              />
            </app-field>
            <app-field
              [label]="'companies.form.paymentMethod' | translate"
              [hint]="'companies.form.paymentMethodHelp' | translate"
              [error]="errorFor('paymentMethodId')"
            >
              <app-select formControlName="paymentMethodId" [options]="paymentMethodOptions()" />
            </app-field>
          </div>
        </app-panel>

        <div class="flex flex-wrap justify-end gap-2">
          <a
            appButton
            variant="ghost"
            [routerLink]="editing() ? ['/empresas', companyId()] : ['/empresas']"
            >{{ 'companies.new.cancel' | translate }}</a
          >
          <button appButton variant="primary" type="submit" [loading]="saving()">
            @if (!saving() && !editing()) {
              <app-icon name="lucidePlus" />
            }
            {{
              (saving()
                ? 'companies.new.saving'
                : editing()
                  ? 'companies.form.saveChanges'
                  : 'companies.new.save'
              ) | translate
            }}
          </button>
        </div>
      </form>
    }
  `,
})
export class CompanyFormPage {
  private readonly api = inject(CompaniesService);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  private readonly translate = inject(TranslateService);
  private readonly i18n = inject(I18n);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly document = inject(DOCUMENT);

  /** Parámetro de la ruta al editar; sin él, es un alta. */
  readonly companyId = input<string>();
  protected readonly editing = computed(() => !!this.companyId());

  private readonly fb = inject(NonNullableFormBuilder);
  protected readonly form = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(200)]],
    tradeName: ['', Validators.maxLength(200)],
    taxId: ['', [Validators.required, Validators.maxLength(15)]],
    isCustomer: [true],
    isSupplier: [false],
    address: this.fb.group({
      line1: ['', Validators.maxLength(200)],
      line2: ['', Validators.maxLength(200)],
      postalCode: ['', Validators.maxLength(20)],
      city: ['', Validators.maxLength(100)],
      province: ['', Validators.maxLength(100)],
      country: ['ES', Validators.required],
    }),
    email: ['', [Validators.email, Validators.maxLength(254)]],
    phone: ['', Validators.maxLength(30)],
    website: ['', Validators.maxLength(200)],
    creditLimit: ['', Validators.pattern(AMOUNT)],
    /** Vacío: la forma de pago por defecto del tenant. */
    paymentMethodId: [''],
  });

  protected readonly saving = signal(false);
  protected readonly stale = signal(false);
  protected readonly loaded = signal<Company | null>(null);
  protected readonly loadFailed = signal(false);
  private etag = '';
  /** Una clave por intento de alta: si el usuario reintenta tras un fallo de red, el servidor no duplica. */
  private idempotencyKey = crypto.randomUUID();

  private readonly formEvents = toSignal(this.form.events);
  /** Emite cuando llegan las traducciones de empresas (se cargan con la ruta) y en cada cambio de idioma. */
  private readonly language = toSignal(this.translate.stream('companies.form.paymentMethod'));

  protected readonly countries = computed(() => {
    const language = this.i18n.current();
    return COUNTRIES.map((code) => ({ code, name: countryName(code, language) })).sort((a, b) =>
      a.name.localeCompare(b.name, language),
    );
  });

  protected readonly countryOptions = computed<SelectOption<string>[]>(() =>
    this.countries().map(({ code, name }) => ({ value: code, label: name })),
  );

  /** Formas de pago del tenant (paso 1.12). Si no se pueden leer, solo queda «la por defecto». */
  private readonly paymentMethods = toSignal(
    inject(PaymentMethodsService)
      .listPaymentMethods()
      .pipe(
        map((list) => list.items),
        catchError(() => of([])),
      ),
    { initialValue: [] },
  );

  /** La opción vacía es «la por defecto», con su nombre para que se sepa cuál es. */
  protected readonly paymentMethodOptions = computed<SelectOption<string>[]>(() => {
    this.language();
    const methods = this.paymentMethods();
    const byDefault = methods.find((method) => method.isDefault);
    return [
      {
        value: '',
        label: byDefault
          ? this.translate.instant('companies.form.paymentMethodDefaultNamed', {
              name: byDefault.name,
            })
          : this.translate.instant('companies.form.paymentMethodDefault'),
      },
      ...methods.map((method) => ({ value: method.id, label: method.name })),
    ];
  });

  /** Posibles duplicados del nombre o el NIF que se escriben, con retardo para no pedir a cada tecla. */
  protected readonly duplicates = toSignal(
    merge(this.form.controls.name.valueChanges, this.form.controls.taxId.valueChanges).pipe(
      debounceTime(400),
      map(() => ({
        name: this.form.controls.name.value.trim(),
        taxId: this.form.controls.taxId.value.trim(),
      })),
      distinctUntilChanged((a, b) => a.name === b.name && a.taxId === b.taxId),
      switchMap(({ name, taxId }) =>
        name.length < 3 && taxId.length < 9
          ? of<Duplicate[]>([])
          : this.api
              .findCompanyDuplicates({
                name: name || undefined,
                taxId: taxId ? normalizeTaxId(taxId) : undefined,
                excludeId: this.companyId(),
              })
              .pipe(map((list) => list.items)),
      ),
    ),
    { initialValue: [] as Duplicate[] },
  );

  /** Error de «cliente o proveedor»: el del servidor (422) o, si no marca ninguna, el texto de ayuda en rojo. */
  protected readonly kindError = computed(() => {
    this.formEvents();
    this.language();
    const control = this.form.controls.isCustomer;
    if (control.errors?.['server']) {
      return controlErrorMessage(control, this.translate);
    }
    return this.form.touched && this.missingKind()
      ? (this.translate.instant('companies.form.kindHelp') as string)
      : null;
  });

  private missingKind(): boolean {
    return !this.form.controls.isCustomer.value && !this.form.controls.isSupplier.value;
  }

  constructor() {
    effect(() => {
      if (this.companyId()) {
        this.load();
      }
    });
  }

  protected load(): void {
    const id = this.companyId();
    if (!id) {
      return;
    }
    this.stale.set(false);
    this.api
      .getCompany(id, { observe: 'response', context: handles(404) })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          const company = response.body;
          if (!company) {
            return;
          }
          this.etag = response.headers.get('ETag') ?? '';
          this.loaded.set(company);
          this.form.reset({
            name: company.name,
            tradeName: company.tradeName ?? '',
            taxId: company.taxId,
            isCustomer: company.isCustomer,
            isSupplier: company.isSupplier,
            address: {
              line1: company.address.line1 ?? '',
              line2: company.address.line2 ?? '',
              postalCode: company.address.postalCode ?? '',
              city: company.address.city ?? '',
              province: company.address.province ?? '',
              country: company.address.country,
            },
            email: company.email ?? '',
            phone: company.phone ?? '',
            website: company.website ?? '',
            creditLimit: company.creditLimit
              ? this.i18n.current() === 'es'
                ? company.creditLimit.amount.replace('.', ',')
                : company.creditLimit.amount
              : '',
            paymentMethodId: company.paymentMethodId ?? '',
          });
        },
        error: () => this.loadFailed.set(true),
      });
  }

  protected errorFor(path: string): string | null {
    this.formEvents();
    this.language();
    return controlErrorMessage(this.form.get(path), this.translate);
  }

  protected submit(): void {
    if (this.saving()) {
      return;
    }
    if (this.form.invalid || this.missingKind()) {
      this.form.markAllAsTouched();
      this.focusFirstInvalid();
      return;
    }
    this.saving.set(true);
    const body = this.toBody();
    const id = this.companyId();
    const request = id
      ? this.api.updateCompany(
          id,
          body,
          { 'If-Match': this.etag },
          { context: handles(409, 412, 422) },
        )
      : this.api.createCompany(
          body,
          { 'Idempotency-Key': this.idempotencyKey },
          { context: handles(409, 422) },
        );
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (company) => {
        this.toasts.success(
          this.translate.instant(id ? 'companies.form.updated' : 'companies.new.created', {
            name: company.name,
          }),
        );
        void this.router.navigate(['/empresas', company.id]);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.handleError(error);
      },
    });
  }

  private toBody(): CompanyUpdate {
    const value = this.form.getRawValue();
    const optional = (text: string) => text.trim() || null;
    const limit = value.creditLimit.trim().replace(',', '.');
    return {
      name: value.name.trim(),
      taxId: normalizeTaxId(value.taxId),
      tradeName: optional(value.tradeName),
      isCustomer: value.isCustomer,
      isSupplier: value.isSupplier,
      address: {
        line1: optional(value.address.line1),
        line2: optional(value.address.line2),
        postalCode: optional(value.address.postalCode),
        city: optional(value.address.city),
        province: optional(value.address.province),
        country: value.address.country,
      },
      email: optional(value.email),
      phone: optional(value.phone),
      website: optional(value.website),
      creditLimit: limit ? { amount: limit, currency: 'EUR' } : null,
      paymentMethodId: value.paymentMethodId || null,
    };
  }

  private handleError(error: unknown): void {
    // Si el servidor llegó a responder, el siguiente intento es otra petición: clave nueva.
    if (error instanceof HttpErrorResponse && error.status !== 0) {
      this.idempotencyKey = crypto.randomUUID();
    }
    const problem = toProblem(error);
    if (problem?.status === 412) {
      this.stale.set(true);
    } else if (problem?.status === 422) {
      applyServerErrors(this.form, problem);
      this.focusFirstInvalid();
    } else if (problem?.code === 'company.tax_id.duplicate') {
      setServerError(this.form.controls.taxId, problem.code, problem.title);
      this.focusFirstInvalid();
    } else if (problem?.status === 409) {
      this.toasts.error(this.translate.instant('errors.conflict'), problem.traceId);
    }
    // El resto de errores ya los avisa el interceptor.
  }

  /** Lleva el foco al primer campo con error, para teclado y lectores de pantalla. */
  private focusFirstInvalid(): void {
    afterNextRender(
      () => {
        const invalid = this.document.querySelector<HTMLElement>('form [aria-invalid="true"]');
        const kind = this.kindError()
          ? this.document.querySelector<HTMLElement>('form input[formcontrolname="isCustomer"]')
          : null;
        // El primero en el orden de la página: las casillas van detrás del NIF y delante de la dirección.
        const first =
          invalid && kind
            ? invalid.compareDocumentPosition(kind) & Node.DOCUMENT_POSITION_FOLLOWING
              ? invalid
              : kind
            : (invalid ?? kind);
        first?.focus();
      },
      { injector: this.injector },
    );
  }
}
