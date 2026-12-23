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
import { Observable } from 'rxjs';

import {
  PaymentMethodsService,
  type PaymentMeans,
  type PaymentMethod,
  type PaymentMethodInput,
} from '../../api';
import { applyServerErrors, controlErrorMessage } from '../../core/forms/server-errors';
import { handles, toProblem } from '../../core/http/http-context';
import { I18n } from '../../core/i18n/i18n';
import { Alert } from '../../ui/alert/alert';
import { Button } from '../../ui/button/button';
import { Checkbox } from '../../ui/checkbox/checkbox';
import { Field } from '../../ui/field/field';
import { FormActions } from '../../ui/form-actions/form-actions';
import { Icon } from '../../ui/icon/icon';
import { Input } from '../../ui/input/input';
import { Panel } from '../../ui/panel/panel';
import { Select, type SelectOption } from '../../ui/select/select';
import { Toasts } from '../../ui/toast/toast';

const MEANS: PaymentMeans[] = ['transfer', 'direct_debit', 'card', 'cash', 'other'];
/** Porcentaje con coma o punto y hasta 2 decimales; se envía con punto. */
const PERCENTAGE = /^\d{1,3}([.,]\d{1,2})?$/;
const toPercentage = (value: string) => value.trim().replace(',', '.');

/**
 * Alta y edición de una forma de pago (paso 1.12) con sus vencimientos: a cuántos días de la factura y qué parte del
 * total. Los porcentajes tienen que sumar 100; mientras se editan, se ve cuánto suman.
 */
@Component({
  selector: 'app-payment-method-form-page',
  imports: [
    Alert,
    Button,
    Checkbox,
    Field,
    FormActions,
    Icon,
    Input,
    Panel,
    ReactiveFormsModule,
    RouterLink,
    Select,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <form
      class="flex max-w-[920px] flex-col gap-10"
      [formGroup]="form"
      (ngSubmit)="save()"
      novalidate
    >
      <h2 class="wide text-h2">
        {{
          editing()
            ? ('settings.paymentMethods.editTitle' | translate: { name: loaded()?.name })
            : ('settings.paymentMethods.newTitle' | translate)
        }}
      </h2>

      @if (stale()) {
        <app-alert tone="warn"
          >{{ 'settings.paymentMethods.stale' | translate
          }}<button alertActions appButton size="sm" type="button" (click)="load()">
            <app-icon name="lucideRefreshCw" />{{ 'settings.company.reload' | translate }}
          </button></app-alert
        >
      }

      <app-panel split [heading]="'settings.paymentMethods.data' | translate">
        <div class="grid grid-cols-2 gap-x-5 gap-y-4 max-[700px]:grid-cols-1">
          <app-field
            [label]="'settings.paymentMethods.name' | translate"
            [error]="errorFor('name')"
            required
          >
            <input appInput formControlName="name" maxlength="100" />
          </app-field>
          <app-field
            [label]="'settings.paymentMethods.meansLabel' | translate"
            [error]="errorFor('means')"
            required
          >
            <app-select formControlName="means" [options]="meansOptions()" />
          </app-field>
          <app-checkbox class="col-span-2 max-[700px]:col-span-1" formControlName="isDefault">
            {{ 'settings.paymentMethods.isDefault' | translate }}
          </app-checkbox>
        </div>
      </app-panel>

      <app-panel
        split
        [heading]="'settings.paymentMethods.installments' | translate"
        [description]="'settings.paymentMethods.installmentsHelp' | translate"
      >
        <div class="flex flex-col gap-4" formArrayName="installments">
          @for (installment of installments.controls; track installment; let i = $index) {
            <fieldset
              class="grid grid-cols-[repeat(2,minmax(0,1fr))_auto] items-start gap-x-4 gap-y-3 border-b border-border pb-4 last:border-b-0 last:pb-0 max-[700px]:grid-cols-1"
              [formGroupName]="i"
            >
              <legend class="sr-only">
                {{ 'settings.paymentMethods.installmentN' | translate: { n: i + 1 } }}
              </legend>
              <app-field
                [label]="'settings.paymentMethods.days' | translate"
                [error]="errorFor('installments.' + i + '.days')"
                required
              >
                <input appInput numeric type="number" min="0" max="365" formControlName="days" />
              </app-field>
              <app-field
                [label]="'settings.paymentMethods.percentage' | translate"
                [error]="errorFor('installments.' + i + '.percentage')"
                required
              >
                <input appInput numeric inputmode="decimal" formControlName="percentage" />
              </app-field>
              <button
                appButton
                type="button"
                variant="ghost"
                iconOnly
                class="mt-6 max-[700px]:mt-0"
                [disabled]="installments.length === 1"
                [attr.aria-label]="
                  'settings.paymentMethods.removeInstallment' | translate: { n: i + 1 }
                "
                (click)="removeInstallment(i)"
              >
                <app-icon name="lucideTrash2" />
              </button>
            </fieldset>
          }
        </div>
        <div class="mt-4 flex flex-wrap items-center justify-between gap-3">
          <button
            appButton
            type="button"
            size="sm"
            [disabled]="installments.length >= 12"
            (click)="addInstallment()"
          >
            <app-icon name="lucidePlus" />{{ 'settings.paymentMethods.addInstallment' | translate }}
          </button>
          <p
            class="num text-small"
            [class.text-err]="total() !== 100"
            [class.text-text-2]="total() === 100"
            aria-live="polite"
          >
            {{ 'settings.paymentMethods.total' | translate: { total: totalText() } }}
          </p>
        </div>
        @if (errorFor('installments'); as error) {
          <p class="mt-2 text-small text-err" role="alert">{{ error }}</p>
        }
      </app-panel>

      <app-form-actions split
        ><button appButton variant="primary" type="submit" [loading]="saving()">
          {{ 'settings.paymentMethods.save' | translate }}</button
        ><a appButton variant="ghost" routerLink="..">{{
          'settings.paymentMethods.cancel' | translate
        }}</a></app-form-actions
      >
    </form>
  `,
})
export class PaymentMethodFormPage {
  private readonly api = inject(PaymentMethodsService);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly document = inject(DOCUMENT);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly i18n = inject(I18n);

  /** Parámetro de la ruta; sin él, es un alta. */
  readonly paymentMethodId = input<string>();
  protected readonly editing = computed(() => !!this.paymentMethodId());

  protected readonly form = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(100)]],
    means: this.fb.control<PaymentMeans>('transfer', Validators.required),
    isDefault: [false],
    installments: this.fb.array([this.installmentGroup({ days: 30, percentage: '100' })]),
  });

  protected readonly saving = signal(false);
  protected readonly stale = signal(false);
  protected readonly loaded = signal<PaymentMethod | null>(null);
  private etag = '';
  private idempotencyKey = crypto.randomUUID();

  private readonly formEvents = toSignal(this.form.events);
  /** Emite cuando llegan las traducciones de Ajustes (se cargan con la ruta) y en cada cambio de idioma. */
  private readonly language = toSignal(this.translate.stream('settings.title'));

  protected readonly meansOptions = computed<SelectOption<PaymentMeans>[]>(() => {
    this.language();
    return MEANS.map((means) => ({
      value: means,
      label: this.translate.instant(`settings.paymentMethods.means.${means}`) as string,
    }));
  });

  /** Suma de los porcentajes en céntimos de punto, para no arrastrar errores de coma flotante. */
  protected readonly total = computed(() => {
    this.formEvents();
    const hundredths = this.installments.controls.reduce((sum, group) => {
      const value = group.controls.percentage.value;
      return PERCENTAGE.test(value) ? sum + Math.round(Number(toPercentage(value)) * 100) : sum;
    }, 0);
    return hundredths / 100;
  });

  protected readonly totalText = computed(() =>
    new Intl.NumberFormat(this.i18n.current(), { maximumFractionDigits: 2 }).format(this.total()),
  );

  protected get installments() {
    return this.form.controls.installments;
  }

  constructor() {
    effect(() => {
      if (this.paymentMethodId()) {
        this.load();
      }
    });
  }

  protected load(): void {
    const id = this.paymentMethodId();
    if (!id) {
      return;
    }
    this.api
      .getPaymentMethod(id, { observe: 'response' })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((response) => this.apply(response));
  }

  protected addInstallment(): void {
    const last = this.installments.at(this.installments.length - 1)?.controls.days.value ?? 0;
    this.installments.push(this.installmentGroup({ days: Number(last) + 30, percentage: '' }));
    afterNextRender(
      () =>
        this.document
          .querySelectorAll<HTMLInputElement>('input[formcontrolname="percentage"]')
          .item(this.installments.length - 1)
          ?.focus(),
      { injector: this.injector },
    );
  }

  protected removeInstallment(index: number): void {
    this.installments.removeAt(index);
    this.installments.markAsDirty();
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
    const id = this.paymentMethodId();
    const request: Observable<HttpResponse<PaymentMethod>> = id
      ? this.api.updatePaymentMethod(
          id,
          this.toInput(),
          { 'If-Match': this.etag },
          {
            observe: 'response',
            context: handles(412, 422),
          },
        )
      : this.api.createPaymentMethod(
          this.toInput(),
          { 'Idempotency-Key': this.idempotencyKey },
          {
            observe: 'response',
            context: handles(422),
          },
        );
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        this.saving.set(false);
        this.toasts.success(
          this.translate.instant('settings.paymentMethods.saved', {
            name: response.body?.name ?? '',
          }),
        );
        void this.router.navigate(['/ajustes/formas-de-pago']);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        const problem = toProblem(error);
        if (problem?.status === 412) {
          this.stale.set(true);
        } else if (problem?.status === 422) {
          applyServerErrors(this.form, problem);
          this.focusFirstInvalid();
        }
      },
    });
  }

  protected errorFor(path: string): string | null {
    this.formEvents();
    this.language();
    return controlErrorMessage(this.form.get(path), this.translate);
  }

  private installmentGroup(installment: { days: number; percentage: string }) {
    return this.fb.group({
      days: [installment.days, [Validators.required, Validators.min(0), Validators.max(365)]],
      percentage: [installment.percentage, [Validators.required, Validators.pattern(PERCENTAGE)]],
    });
  }

  private apply(response: HttpResponse<PaymentMethod>): void {
    const method = response.body;
    if (!method) {
      return;
    }
    this.etag = response.headers.get('ETag') ?? '';
    this.loaded.set(method);
    this.stale.set(false);
    this.installments.clear();
    method.installments.forEach((installment) =>
      this.installments.push(this.installmentGroup(installment)),
    );
    this.form.patchValue({ name: method.name, means: method.means, isDefault: method.isDefault });
    this.form.markAsPristine();
  }

  private toInput(): PaymentMethodInput {
    const value = this.form.getRawValue();
    return {
      name: value.name.trim(),
      means: value.means,
      isDefault: value.isDefault,
      installments: value.installments.map((installment) => ({
        days: Number(installment.days),
        percentage: toPercentage(installment.percentage),
      })),
    };
  }

  private focusFirstInvalid(): void {
    afterNextRender(
      () => this.document.querySelector<HTMLElement>('form [aria-invalid="true"]')?.focus(),
      { injector: this.injector },
    );
  }
}
