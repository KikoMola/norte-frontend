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

import { CompaniesService, type ContactInput, type ContactRole } from '../../api';
import { applyServerErrors, controlErrorMessage } from '../../core/forms/server-errors';
import { handles, toProblem } from '../../core/http/http-context';
import { Alert } from '../../ui/alert/alert';
import { Button } from '../../ui/button/button';
import { Field } from '../../ui/field/field';
import { FormActions } from '../../ui/form-actions/form-actions';
import { Icon } from '../../ui/icon/icon';
import { Input } from '../../ui/input/input';
import { PageHeader } from '../../ui/page-header/page-header';
import { Panel } from '../../ui/panel/panel';
import { Select, type SelectOption } from '../../ui/select/select';
import { Toasts } from '../../ui/toast/toast';

const ROLES: ContactRole[] = ['billing', 'decision_maker', 'purchasing', 'technical', 'other'];

/** Alta y edición de un contacto de empresa (paso 1.10). Al guardar vuelve a la pestaña de contactos. */
@Component({
  selector: 'app-contact-form-page',
  imports: [
    Alert,
    Button,
    Field,
    FormActions,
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
        (editing() ? 'companies.contacts.editTitle' : 'companies.contacts.newTitle') | translate
      "
      [back]="companyName() ?? ('companies.new.breadcrumb' | translate)"
      [backLink]="backLink()"
    />

    <form
      class="flex max-w-[920px] flex-col gap-8"
      [formGroup]="form"
      (ngSubmit)="submit()"
      novalidate
    >
      @if (stale()) {
        <app-alert tone="warn"
          >{{ 'companies.contacts.stale' | translate
          }}<button alertActions appButton size="sm" type="button" (click)="load()">
            <app-icon name="lucideRefreshCw" />{{ 'companies.form.reload' | translate }}
          </button></app-alert
        >
      }
      <app-panel split [heading]="'companies.contacts.sections.data' | translate">
        <div class="grid grid-cols-2 gap-x-5 gap-y-4 max-[900px]:grid-cols-1">
          <app-field
            [label]="'companies.contacts.firstName' | translate"
            [error]="errorFor('firstName')"
            required
          >
            <input appInput formControlName="firstName" autocomplete="given-name" maxlength="100" />
          </app-field>
          <app-field
            [label]="'companies.contacts.lastName' | translate"
            [error]="errorFor('lastName')"
          >
            <input appInput formControlName="lastName" autocomplete="family-name" maxlength="100" />
          </app-field>
          <app-field
            [label]="'companies.contacts.jobTitle' | translate"
            [error]="errorFor('jobTitle')"
          >
            <input
              appInput
              formControlName="jobTitle"
              autocomplete="organization-title"
              maxlength="100"
            />
          </app-field>
          <app-field
            [label]="'companies.contacts.role' | translate"
            [hint]="'companies.contacts.roleHelp' | translate"
            [error]="errorFor('role')"
          >
            <app-select formControlName="role" [options]="roleOptions()" />
          </app-field>
          <app-field [label]="'companies.contacts.email' | translate" [error]="errorFor('email')">
            <input
              appInput
              type="email"
              formControlName="email"
              autocomplete="email"
              maxlength="254"
            />
          </app-field>
          <app-field [label]="'companies.contacts.phone' | translate" [error]="errorFor('phone')">
            <input appInput type="tel" formControlName="phone" autocomplete="tel" maxlength="30" />
          </app-field>
        </div>
      </app-panel>

      <app-form-actions split>
        <button appButton variant="primary" type="submit" [loading]="saving()">
          {{ (saving() ? 'companies.contacts.saving' : 'companies.contacts.save') | translate }}
        </button>
        <a appButton variant="ghost" [routerLink]="backLink()">{{
          'companies.new.cancel' | translate
        }}</a>
      </app-form-actions>
    </form>
  `,
})
export class ContactFormPage {
  private readonly api = inject(CompaniesService);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly document = inject(DOCUMENT);

  readonly companyId = input.required<string>();
  /** Sin él, es un alta. */
  readonly contactId = input<string>();
  protected readonly editing = computed(() => !!this.contactId());
  protected readonly backLink = computed(() => ['/empresas', this.companyId(), 'contactos']);

  protected readonly form = inject(NonNullableFormBuilder).group({
    firstName: ['', [Validators.required, Validators.maxLength(100)]],
    lastName: ['', Validators.maxLength(100)],
    jobTitle: ['', Validators.maxLength(100)],
    role: ['' as ContactRole | ''],
    email: ['', [Validators.email, Validators.maxLength(254)]],
    phone: ['', Validators.maxLength(30)],
  });

  protected readonly saving = signal(false);
  protected readonly stale = signal(false);
  protected readonly companyName = signal<string | null>(null);
  private etag = '';
  private idempotencyKey = crypto.randomUUID();

  private readonly formEvents = toSignal(this.form.events);
  /** Emite cuando llegan las traducciones de empresas (se cargan con la ruta) y en cada cambio de idioma. */
  private readonly language = toSignal(this.translate.stream('companies.form.paymentMethod'));

  /** «Sin función» es la opción vacía: el contacto se guarda sin rol. */
  protected readonly roleOptions = computed<SelectOption<ContactRole | ''>[]>(() => {
    this.language();
    return [
      { value: '', label: this.translate.instant('companies.contacts.noRole') },
      ...ROLES.map((role) => ({
        value: role,
        label: this.translate.instant(`companies.contacts.roles.${role}`),
      })),
    ];
  });

  constructor() {
    effect(() => {
      this.api
        .getCompany(this.companyId(), { context: handles(404) })
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (company) => this.companyName.set(company.name),
          error: () => undefined,
        });
      if (this.contactId()) {
        this.load();
      }
    });
  }

  protected load(): void {
    const contactId = this.contactId();
    if (!contactId) {
      return;
    }
    this.stale.set(false);
    this.api
      .getCompanyContact(this.companyId(), contactId, { observe: 'response' })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((response) => {
        const contact = response.body;
        if (!contact) {
          return;
        }
        this.etag = response.headers.get('ETag') ?? '';
        this.form.reset({
          firstName: contact.firstName,
          lastName: contact.lastName ?? '',
          jobTitle: contact.jobTitle ?? '',
          role: contact.role ?? '',
          email: contact.email ?? '',
          phone: contact.phone ?? '',
        });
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
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.focusFirstInvalid();
      return;
    }
    this.saving.set(true);
    const value = this.form.getRawValue();
    const optional = (text: string) => text.trim() || null;
    const body: ContactInput = {
      firstName: value.firstName.trim(),
      lastName: optional(value.lastName),
      jobTitle: optional(value.jobTitle),
      role: value.role || null,
      email: optional(value.email),
      phone: optional(value.phone),
    };
    const contactId = this.contactId();
    const request = contactId
      ? this.api.updateCompanyContact(
          this.companyId(),
          contactId,
          body,
          { 'If-Match': this.etag },
          {
            context: handles(412, 422),
          },
        )
      : this.api.createCompanyContact(
          this.companyId(),
          body,
          { 'Idempotency-Key': this.idempotencyKey },
          { context: handles(422) },
        );
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (contact) => {
        this.toasts.success(
          this.translate.instant('companies.contacts.saved', { name: contact.firstName }),
        );
        void this.router.navigate(this.backLink());
      },
      error: (error: unknown) => {
        this.saving.set(false);
        if (error instanceof HttpErrorResponse && error.status !== 0) {
          this.idempotencyKey = crypto.randomUUID();
        }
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

  private focusFirstInvalid(): void {
    afterNextRender(
      () => this.document.querySelector<HTMLElement>('form [aria-invalid="true"]')?.focus(),
      { injector: this.injector },
    );
  }
}
