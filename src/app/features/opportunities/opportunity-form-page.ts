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
import { rxResource, takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Observable, catchError, map, of } from 'rxjs';

import {
  CompaniesService,
  type Opportunity,
  type OpportunityInput,
  OpportunitiesService,
  UsersService,
} from '../../api';
import { Session } from '../../core/auth/session';
import { applyServerErrors, controlErrorMessage } from '../../core/forms/server-errors';
import { handles, toProblem } from '../../core/http/http-context';
import { I18n } from '../../core/i18n/i18n';
import { Alert } from '../../ui/alert/alert';
import { Button } from '../../ui/button/button';
import { Combobox, type ComboboxOption } from '../../ui/combobox/combobox';
import { DatePicker } from '../../ui/date-picker/date-picker';
import { Field } from '../../ui/field/field';
import { FormActions } from '../../ui/form-actions/form-actions';
import { Icon } from '../../ui/icon/icon';
import { Input } from '../../ui/input/input';
import { PageHeader } from '../../ui/page-header/page-header';
import { Panel } from '../../ui/panel/panel';
import { Select, type SelectOption } from '../../ui/select/select';
import { Textarea } from '../../ui/textarea/textarea';
import { Toasts } from '../../ui/toast/toast';

/** Importe con coma o punto y hasta 2 decimales; se envía con punto. */
const AMOUNT = /^\d{1,15}([.,]\d{1,2})?$/;
const PROBABILITY = /^(100|\d{1,2})$/;

/**
 * Alta y edición de una oportunidad (paso 2.6). La empresa se busca como
 * el cliente de una factura; el contacto se elige entre los de esa empresa. Sin probabilidad, toma la de la etapa.
 */
@Component({
  selector: 'app-opportunity-form-page',
  imports: [
    Alert,
    Button,
    Combobox,
    DatePicker,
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
          ? ('opportunities.form.editTitle' | translate: { title: loaded()?.title })
          : ('opportunities.form.newTitle' | translate)
      "
      [back]="'opportunities.list.title' | translate"
      backLink="/oportunidades"
    />

    <form
      class="flex max-w-[920px] flex-col gap-10"
      [formGroup]="form"
      (ngSubmit)="save()"
      novalidate
    >
      @if (stale()) {
        <app-alert tone="warn"
          >{{ 'opportunities.stale' | translate
          }}<button alertActions appButton size="sm" type="button" (click)="load()">
            <app-icon name="lucideRefreshCw" />{{ 'opportunities.reload' | translate }}
          </button></app-alert
        >
      }

      <app-panel split [heading]="'opportunities.form.sections.what' | translate">
        <div class="grid grid-cols-2 gap-x-5 gap-y-4 max-[700px]:grid-cols-1">
          <app-field
            class="col-span-2 max-[700px]:col-span-1"
            [label]="'opportunities.form.title' | translate"
            [hint]="'opportunities.form.titleHelp' | translate"
            [error]="errorFor('title')"
            required
          >
            <input appInput formControlName="title" maxlength="200" />
          </app-field>
          <app-field
            [label]="'opportunities.form.company' | translate"
            [error]="errorFor('companyId')"
            required
          >
            <app-combobox
              formControlName="companyId"
              [options]="companyOptions()"
              [label]="companyName()"
              [placeholder]="'opportunities.form.companyPlaceholder' | translate"
              [emptyText]="'opportunities.form.noCompanies' | translate"
              [toggleLabel]="'opportunities.form.showCompanies' | translate"
              (query)="companyQuery.set($event)"
              (picked)="companyName.set($event.label)"
            />
          </app-field>
          <app-field
            [label]="'opportunities.form.contact' | translate"
            [error]="errorFor('contactId')"
          >
            <app-select formControlName="contactId" [options]="contactOptions()" />
          </app-field>
        </div>
      </app-panel>

      <app-panel split [heading]="'opportunities.form.sections.forecast' | translate">
        <div class="grid grid-cols-3 gap-x-5 gap-y-4 max-[900px]:grid-cols-1">
          <app-field
            [label]="'opportunities.form.amount' | translate"
            [hint]="'opportunities.form.amountHelp' | translate"
            [error]="errorFor('amount')"
            required
          >
            <input appInput numeric inputmode="decimal" formControlName="amount" maxlength="20" />
          </app-field>
          <app-field
            [label]="'opportunities.form.stage' | translate"
            [error]="errorFor('stageId')"
            required
          >
            <app-select formControlName="stageId" [options]="stageOptions()" />
          </app-field>
          <app-field
            [label]="'opportunities.form.probability' | translate"
            [hint]="'opportunities.form.probabilityHelp' | translate"
            [error]="errorFor('probability')"
          >
            <input
              appInput
              numeric
              inputmode="numeric"
              formControlName="probability"
              maxlength="3"
            />
          </app-field>
          <app-field
            [label]="'opportunities.form.expectedCloseDate' | translate"
            [error]="errorFor('expectedCloseDate')"
            required
          >
            <app-date-picker
              formControlName="expectedCloseDate"
              [openLabel]="'opportunities.form.openCalendar' | translate"
              [previousLabel]="'opportunities.form.previousMonth' | translate"
              [nextLabel]="'opportunities.form.nextMonth' | translate"
            />
          </app-field>
          <app-field
            [label]="'opportunities.form.owner' | translate"
            [error]="errorFor('ownerId')"
            required
          >
            <app-select formControlName="ownerId" [options]="ownerOptions()" />
          </app-field>
          <app-field
            class="col-span-3 max-[900px]:col-span-1"
            [label]="'opportunities.form.description' | translate"
            [error]="errorFor('description')"
          >
            <textarea
              appTextarea
              formControlName="description"
              rows="3"
              maxlength="2000"
            ></textarea>
          </app-field>
        </div>
      </app-panel>

      <app-form-actions split
        ><button appButton variant="primary" type="submit" [loading]="saving()">
          {{ 'opportunities.form.save' | translate }}</button
        ><a appButton variant="ghost" [routerLink]="cancelLink()">{{
          'opportunities.cancel' | translate
        }}</a></app-form-actions
      >
    </form>
  `,
})
export class OpportunityFormPage {
  private readonly api = inject(OpportunitiesService);
  private readonly companies = inject(CompaniesService);
  private readonly session = inject(Session);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  private readonly translate = inject(TranslateService);
  private readonly i18n = inject(I18n);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly document = inject(DOCUMENT);
  private readonly fb = inject(NonNullableFormBuilder);

  /** Parámetro de la ruta; sin él, es un alta. */
  readonly opportunityId = input<string>();
  /** `?empresa=<id>`: alta desde la ficha de una empresa. */
  readonly empresa = input<string>();
  protected readonly editing = computed(() => !!this.opportunityId());

  protected readonly form = this.fb.group({
    title: ['', [Validators.required, Validators.maxLength(200)]],
    companyId: ['', Validators.required],
    contactId: [''],
    amount: ['', [Validators.required, Validators.pattern(AMOUNT)]],
    stageId: ['', Validators.required],
    probability: ['', Validators.pattern(PROBABILITY)],
    expectedCloseDate: ['', Validators.required],
    ownerId: [this.session.user()?.id ?? '', Validators.required],
    description: ['', Validators.maxLength(2000)],
  });

  protected readonly saving = signal(false);
  protected readonly stale = signal(false);
  protected readonly loaded = signal<Opportunity | null>(null);
  protected readonly companyQuery = signal('');
  protected readonly companyName = signal('');
  private etag = '';
  private idempotencyKey = crypto.randomUUID();

  private readonly formEvents = toSignal(this.form.events);
  private readonly language = toSignal(this.translate.stream('opportunities.form.title'));
  private readonly companyId = toSignal(this.form.controls.companyId.valueChanges, {
    initialValue: '',
  });

  private readonly companyResults = rxResource({
    params: () => this.companyQuery(),
    stream: ({ params }) =>
      this.companies.listCompanies({ q: params || undefined, limit: 10 }).pipe(
        map((page) => page.items),
        catchError(() => of([])),
      ),
  });
  protected readonly companyOptions = computed<ComboboxOption[]>(() =>
    (this.companyResults.value() ?? []).map((company) => ({
      value: company.id,
      label: company.name,
      detail: company.taxId,
    })),
  );

  private readonly contacts = rxResource({
    params: () => this.companyId() || undefined,
    stream: ({ params }) =>
      this.companies.listCompanyContacts(params).pipe(
        map((list) => list.items),
        catchError(() => of([])),
      ),
  });
  protected readonly contactOptions = computed<SelectOption<string>[]>(() => {
    this.language();
    return [
      { value: '', label: this.translate.instant('opportunities.form.noContact') as string },
      ...(this.contacts.value() ?? []).map((contact) => ({
        value: contact.id,
        label: [contact.firstName, contact.lastName].filter(Boolean).join(' '),
      })),
    ];
  });

  private readonly stages = toSignal(
    this.api.listOpportunityStages().pipe(
      map((list) => list.items),
      catchError(() => of([])),
    ),
    { initialValue: [] },
  );
  protected readonly stageOptions = computed<SelectOption<string>[]>(() =>
    this.stages().map((stage) => ({
      value: stage.id,
      label: `${stage.name} (${stage.probability} %)`,
    })),
  );

  private readonly users = toSignal(
    inject(UsersService)
      .listUsers()
      .pipe(
        map((list) => list.items),
        catchError(() => of([])),
      ),
    { initialValue: [] },
  );
  protected readonly ownerOptions = computed<SelectOption<string>[]>(() =>
    this.users().map((user) => ({ value: user.id, label: user.name })),
  );

  protected readonly cancelLink = computed(() =>
    this.opportunityId()
      ? ['/oportunidades', this.opportunityId()]
      : this.empresa()
        ? ['/empresas', this.empresa(), 'oportunidades']
        : ['/oportunidades'],
  );

  constructor() {
    effect(() => {
      if (this.opportunityId()) {
        this.load();
      }
    });
    // En un alta, la primera etapa del embudo.
    effect(() => {
      const first = this.stages()[0];
      if (!this.opportunityId() && first && !this.form.controls.stageId.value) {
        this.form.controls.stageId.setValue(first.id);
      }
    });
    // Alta desde la ficha de una empresa: la empresa ya viene puesta.
    effect(() => {
      const companyId = this.empresa();
      if (companyId && !this.opportunityId()) {
        this.companies
          .getCompany(companyId)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe((company) => {
            this.companyName.set(company.name);
            this.form.controls.companyId.setValue(company.id);
          });
      }
    });
    // Al cambiar de empresa, el contacto anterior ya no vale.
    this.form.controls.companyId.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.form.controls.contactId.setValue(''));
  }

  protected load(): void {
    const id = this.opportunityId();
    if (!id) {
      return;
    }
    this.api
      .getOpportunity(id, { observe: 'response' })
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
    const id = this.opportunityId();
    const request: Observable<HttpResponse<Opportunity>> = id
      ? this.api.updateOpportunity(
          id,
          this.toInput(),
          { 'If-Match': this.etag },
          { observe: 'response', context: handles(409, 412, 422) },
        )
      : this.api.createOpportunity(
          this.toInput(),
          { 'Idempotency-Key': this.idempotencyKey },
          { observe: 'response', context: handles(422) },
        );
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        this.saving.set(false);
        const saved = response.body!;
        this.toasts.success(
          this.translate.instant('opportunities.form.saved', { title: saved.title }) as string,
        );
        void this.router.navigate(['/oportunidades', saved.id]);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        const problem = toProblem(error);
        if (problem?.status === 412 || problem?.status === 409) {
          this.stale.set(true);
        } else if (problem?.status === 422) {
          applyServerErrors(this.form, problem);
          this.focusFirstInvalid();
        }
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

  private apply(response: HttpResponse<Opportunity>): void {
    const deal = response.body;
    if (!deal) {
      return;
    }
    this.etag = response.headers.get('ETag') ?? '';
    this.loaded.set(deal);
    this.stale.set(false);
    this.companyName.set(deal.companyName);
    const amount = deal.amount.amount;
    this.form.reset({
      title: deal.title,
      companyId: deal.companyId,
      contactId: deal.contactId ?? '',
      amount: this.i18n.current() === 'es' ? amount.replace('.', ',') : amount,
      stageId: deal.stageId,
      probability: String(deal.probability),
      expectedCloseDate: deal.expectedCloseDate,
      ownerId: deal.ownerId,
      description: deal.description ?? '',
    });
    // reset() dispara el cambio de empresa, que borra el contacto: se vuelve a poner.
    this.form.controls.contactId.setValue(deal.contactId ?? '');
  }

  private toInput(): OpportunityInput {
    const value = this.form.getRawValue();
    return {
      title: value.title.trim(),
      companyId: value.companyId,
      contactId: value.contactId || null,
      amount: { amount: value.amount.trim().replace(',', '.'), currency: 'EUR' },
      probability: value.probability.trim() === '' ? null : Number(value.probability),
      expectedCloseDate: value.expectedCloseDate,
      ownerId: value.ownerId,
      stageId: value.stageId,
      description: value.description.trim() || null,
    };
  }

  private focusFirstInvalid(): void {
    afterNextRender(
      () => this.document.querySelector<HTMLElement>('form [aria-invalid="true"]')?.focus(),
      { injector: this.injector },
    );
  }
}
