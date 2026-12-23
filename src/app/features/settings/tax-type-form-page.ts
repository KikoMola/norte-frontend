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

import { TaxesService, type TaxKind, type TaxType, type TaxTypeInput } from '../../api';
import { applyServerErrors, controlErrorMessage } from '../../core/forms/server-errors';
import { handles, toProblem } from '../../core/http/http-context';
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

/** Porcentaje con coma o punto y hasta 4 decimales; se envía con punto. */
const RATE = /^\d{1,3}([.,]\d{1,4})?$/;
const toRate = (value: string) => value.trim().replace(',', '.');

/**
 * Alta y edición de un tipo impositivo (paso 1.12) con sus tramos de vigencia. La clase (IVA o retención) se elige al
 * crearlo y no cambia; el recargo de equivalencia solo existe en los de IVA.
 */
@Component({
  selector: 'app-tax-type-form-page',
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
            ? ('settings.taxes.editTitle' | translate: { name: loaded()?.name })
            : ('settings.taxes.newTitle' | translate)
        }}
      </h2>

      @if (stale()) {
        <app-alert tone="warn"
          >{{ 'settings.taxes.stale' | translate
          }}<button alertActions appButton size="sm" type="button" (click)="load()">
            <app-icon name="lucideRefreshCw" />{{ 'settings.company.reload' | translate }}
          </button></app-alert
        >
      }

      <app-panel split [heading]="'settings.taxes.data' | translate">
        <div class="grid grid-cols-2 gap-x-5 gap-y-4 max-[700px]:grid-cols-1">
          <app-field
            [label]="'settings.taxes.kind' | translate"
            [hint]="
              (editing() ? 'settings.taxes.kindFixed' : 'settings.taxes.kindHelp') | translate
            "
            [error]="errorFor('kind')"
            required
          >
            <app-select formControlName="kind" [options]="kindOptions()" />
          </app-field>
          <app-field
            [label]="'settings.taxes.name' | translate"
            [error]="errorFor('name')"
            required
          >
            <input appInput formControlName="name" maxlength="100" />
          </app-field>
          <app-checkbox class="col-span-2 max-[700px]:col-span-1" formControlName="isDefault">
            {{ 'settings.taxes.isDefault' | translate }}
          </app-checkbox>
        </div>
      </app-panel>

      <app-panel
        split
        [heading]="'settings.taxes.rates' | translate"
        [description]="'settings.taxes.ratesHelp' | translate"
      >
        <div class="flex flex-col gap-4" formArrayName="rates">
          @for (rate of rates.controls; track rate; let i = $index) {
            <fieldset
              class="grid grid-cols-[repeat(3,minmax(0,1fr))_auto] items-start gap-x-4 gap-y-3 border-b border-border pb-4 last:border-b-0 last:pb-0 max-[700px]:grid-cols-1"
              [formGroupName]="i"
            >
              <legend class="sr-only">
                {{ 'settings.taxes.rateN' | translate: { n: i + 1 } }}
              </legend>
              <app-field
                [label]="'settings.taxes.validFrom' | translate"
                [error]="errorFor('rates.' + i + '.validFrom')"
                required
              >
                <input appInput type="date" formControlName="validFrom" />
              </app-field>
              <app-field
                [label]="'settings.taxes.rate' | translate"
                [error]="errorFor('rates.' + i + '.rate')"
                required
              >
                <input appInput numeric inputmode="decimal" formControlName="rate" />
              </app-field>
              @if (isVat()) {
                <app-field
                  [label]="'settings.taxes.surcharge' | translate"
                  [error]="errorFor('rates.' + i + '.equivalenceSurcharge')"
                >
                  <input
                    appInput
                    numeric
                    inputmode="decimal"
                    formControlName="equivalenceSurcharge"
                  />
                </app-field>
              } @else {
                <span aria-hidden="true"></span>
              }
              <button
                appButton
                type="button"
                variant="ghost"
                iconOnly
                class="mt-6 max-[700px]:mt-0"
                [disabled]="rates.length === 1"
                [attr.aria-label]="'settings.taxes.removeRate' | translate: { n: i + 1 }"
                (click)="removeRate(i)"
              >
                <app-icon name="lucideTrash2" />
              </button>
            </fieldset>
          }
        </div>
        <button appButton type="button" size="sm" class="mt-4" (click)="addRate()">
          <app-icon name="lucidePlus" />{{ 'settings.taxes.addRate' | translate }}
        </button>
      </app-panel>

      <app-form-actions split
        ><button appButton variant="primary" type="submit" [loading]="saving()">
          {{ 'settings.taxes.save' | translate }}</button
        ><a appButton variant="ghost" routerLink="..">{{
          'settings.taxes.cancel' | translate
        }}</a></app-form-actions
      >
    </form>
  `,
})
export class TaxTypeFormPage {
  private readonly api = inject(TaxesService);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly document = inject(DOCUMENT);
  private readonly fb = inject(NonNullableFormBuilder);

  /** Parámetro de la ruta; sin él, es un alta. */
  readonly taxTypeId = input<string>();
  protected readonly editing = computed(() => !!this.taxTypeId());

  protected readonly form = this.fb.group({
    kind: this.fb.control<TaxKind>('vat', Validators.required),
    name: ['', [Validators.required, Validators.maxLength(100)]],
    isDefault: [false],
    rates: this.fb.array([this.rateGroup()]),
  });

  protected readonly saving = signal(false);
  protected readonly stale = signal(false);
  protected readonly loaded = signal<TaxType | null>(null);
  private etag = '';
  private idempotencyKey = crypto.randomUUID();

  private readonly formEvents = toSignal(this.form.events);
  /** Emite cuando llegan las traducciones de Ajustes (se cargan con la ruta) y en cada cambio de idioma. */
  private readonly language = toSignal(this.translate.stream('settings.title'));
  private readonly kind = toSignal(this.form.controls.kind.valueChanges, {
    initialValue: this.form.controls.kind.value,
  });
  protected readonly isVat = computed(() => this.kind() === 'vat');

  protected readonly kindOptions = computed<SelectOption<TaxKind>[]>(() => {
    this.language();
    return (['vat', 'withholding'] as const).map((kind) => ({
      value: kind,
      label: this.translate.instant(`settings.taxes.kinds.${kind}`) as string,
    }));
  });

  protected get rates() {
    return this.form.controls.rates;
  }

  constructor() {
    effect(() => {
      if (this.taxTypeId()) {
        this.load();
      }
    });
  }

  protected load(): void {
    const id = this.taxTypeId();
    if (!id) {
      return;
    }
    this.api
      .getTaxType(id, { observe: 'response' })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((response) => this.apply(response));
  }

  protected addRate(): void {
    this.rates.push(this.rateGroup());
    afterNextRender(
      () =>
        this.document
          .querySelectorAll<HTMLInputElement>('input[formcontrolname="validFrom"]')
          .item(this.rates.length - 1)
          ?.focus(),
      { injector: this.injector },
    );
  }

  protected removeRate(index: number): void {
    this.rates.removeAt(index);
    this.rates.markAsDirty();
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
    const id = this.taxTypeId();
    const request: Observable<HttpResponse<TaxType>> = id
      ? this.api.updateTaxType(
          id,
          this.toInput(),
          { 'If-Match': this.etag },
          {
            observe: 'response',
            context: handles(412, 422),
          },
        )
      : this.api.createTaxType(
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
          this.translate.instant('settings.taxes.saved', { name: response.body?.name ?? '' }),
        );
        void this.router.navigate(['/ajustes/impuestos']);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        const problem = toProblem(error);
        if (problem?.status === 412) {
          this.stale.set(true);
        } else if (problem?.status === 422) {
          applyServerErrors(this.form, problem);
          this.focusFirstInvalid();
        } else if (!id) {
          // Un fallo de red puede haber llegado al servidor: el reintento repite la clave y no duplica.
          return;
        }
      },
    });
  }

  protected errorFor(path: string): string | null {
    this.formEvents();
    this.language();
    return controlErrorMessage(this.form.get(path), this.translate);
  }

  private rateGroup(rate?: TaxType['rates'][number]) {
    return this.fb.group({
      validFrom: [rate?.validFrom ?? '', Validators.required],
      rate: [rate?.rate ?? '', [Validators.required, Validators.pattern(RATE)]],
      equivalenceSurcharge: [rate?.equivalenceSurcharge ?? '', Validators.pattern(RATE)],
    });
  }

  private apply(response: HttpResponse<TaxType>): void {
    const type = response.body;
    if (!type) {
      return;
    }
    this.etag = response.headers.get('ETag') ?? '';
    this.loaded.set(type);
    this.stale.set(false);
    this.rates.clear();
    type.rates.forEach((rate) => this.rates.push(this.rateGroup(rate)));
    this.form.patchValue({ kind: type.kind, name: type.name, isDefault: type.isDefault });
    this.form.controls.kind.disable();
    this.form.markAsPristine();
  }

  private toInput(): TaxTypeInput {
    const value = this.form.getRawValue();
    const vat = value.kind === 'vat';
    return {
      kind: value.kind,
      name: value.name.trim(),
      isDefault: value.isDefault,
      rates: value.rates.map((rate) => ({
        validFrom: rate.validFrom,
        rate: toRate(rate.rate),
        equivalenceSurcharge:
          vat && rate.equivalenceSurcharge ? toRate(rate.equivalenceSurcharge) : null,
      })),
    };
  }

  private focusFirstInvalid(): void {
    afterNextRender(
      () =>
        this.document
          .querySelector<HTMLElement>('form [aria-invalid="true"], form .ng-invalid.ng-touched')
          ?.focus(),
      { injector: this.injector },
    );
  }
}
