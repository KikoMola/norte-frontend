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
import { Router } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Observable, catchError, map, of } from 'rxjs';

import {
  type Activity,
  type ActivityInput,
  type ActivityKind,
  ActivitiesService,
  CompaniesService,
  OpportunitiesService,
  UsersService,
} from '../../api';
import { Session } from '../../core/auth/session';
import { applyServerErrors, controlErrorMessage } from '../../core/forms/server-errors';
import { handles, toProblem } from '../../core/http/http-context';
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
import {
  REMINDERS,
  type ReminderChoice,
  localDate,
  localTime,
  reminderChoice,
  remindAtFor,
  toInstant,
} from './activity-time';

const KINDS: ActivityKind[] = ['call', 'meeting', 'task', 'email'];

/**
 * Registrar o editar una actividad (paso 2.7). Desde la ficha de una empresa o de una oportunidad llega con
 * `?empresa=` y `?oportunidad=` y, al guardar, se vuelve allí. La hora es la local; el recordatorio se elige entre unas
 * pocas opciones relativas a la hora de la actividad.
 */
@Component({
  selector: 'app-activity-form-page',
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
          ? ('activities.form.editTitle' | translate: { subject: loaded()?.subject })
          : ('activities.form.newTitle' | translate)
      "
      [back]="'activities.list.title' | translate"
      backLink="/actividades"
    />

    <form
      class="flex max-w-[920px] flex-col gap-10"
      [formGroup]="form"
      (ngSubmit)="save()"
      novalidate
    >
      @if (stale()) {
        <app-alert tone="warn"
          >{{ 'activities.form.stale' | translate
          }}<button alertActions appButton size="sm" type="button" (click)="load()">
            <app-icon name="lucideRefreshCw" />{{ 'activities.form.reload' | translate }}
          </button></app-alert
        >
      }

      <app-panel split [heading]="'activities.form.sections.what' | translate">
        <div class="grid grid-cols-3 gap-x-5 gap-y-4 max-[900px]:grid-cols-1">
          <app-field
            [label]="'activities.form.kind' | translate"
            [error]="errorFor('kind')"
            required
          >
            <app-select formControlName="kind" [options]="kindOptions()" />
          </app-field>
          <app-field
            class="col-span-2 max-[900px]:col-span-1"
            [label]="'activities.form.subject' | translate"
            [hint]="'activities.form.subjectHelp' | translate"
            [error]="errorFor('subject')"
            required
          >
            <input appInput formControlName="subject" maxlength="200" />
          </app-field>
          <app-field
            [label]="'activities.form.date' | translate"
            [error]="errorFor('date')"
            required
          >
            <app-date-picker
              formControlName="date"
              [openLabel]="'activities.form.openCalendar' | translate"
              [previousLabel]="'activities.form.previousMonth' | translate"
              [nextLabel]="'activities.form.nextMonth' | translate"
            />
          </app-field>
          <app-field
            [label]="'activities.form.time' | translate"
            [error]="errorFor('time')"
            required
          >
            <input appInput type="time" formControlName="time" />
          </app-field>
          <app-field
            [label]="'activities.form.owner' | translate"
            [error]="errorFor('ownerId')"
            required
          >
            <app-select formControlName="ownerId" [options]="ownerOptions()" />
          </app-field>
          <app-field
            class="col-span-3 max-[900px]:col-span-1"
            [label]="'activities.form.reminder' | translate"
            [hint]="'activities.form.reminderHelp' | translate"
          >
            <app-select formControlName="reminder" [options]="reminderOptions()" />
          </app-field>
        </div>
      </app-panel>

      <app-panel split [heading]="'activities.form.sections.related' | translate">
        <div class="grid grid-cols-3 gap-x-5 gap-y-4 max-[900px]:grid-cols-1">
          <app-field
            [label]="'activities.form.company' | translate"
            [error]="errorFor('companyId')"
          >
            <app-combobox
              formControlName="companyId"
              [options]="companyOptions()"
              [label]="companyName()"
              [placeholder]="'activities.form.companyPlaceholder' | translate"
              [emptyText]="'activities.form.noCompanies' | translate"
              [toggleLabel]="'activities.form.showCompanies' | translate"
              (query)="companyQuery.set($event)"
              (picked)="companyName.set($event.label)"
            />
          </app-field>
          <app-field
            [label]="'activities.form.contact' | translate"
            [error]="errorFor('contactId')"
          >
            <app-select formControlName="contactId" [options]="contactOptions()" />
          </app-field>
          <app-field
            [label]="'activities.form.opportunity' | translate"
            [error]="errorFor('opportunityId')"
          >
            <app-select formControlName="opportunityId" [options]="opportunityOptions()" />
          </app-field>
          <app-field
            class="col-span-3 max-[900px]:col-span-1"
            [label]="'activities.form.notes' | translate"
            [error]="errorFor('notes')"
          >
            <textarea appTextarea formControlName="notes" rows="4" maxlength="4000"></textarea>
          </app-field>
        </div>
      </app-panel>

      <app-form-actions split
        ><button appButton variant="primary" type="submit" [loading]="saving()">
          {{ 'activities.form.save' | translate }}</button
        ><button appButton variant="ghost" type="button" (click)="back()">
          {{ 'activities.form.cancel' | translate }}
        </button>
        @if (editing()) {
          <button
            appButton
            variant="ghost"
            type="button"
            class="ml-auto"
            [loading]="deleting()"
            (click)="remove()"
          >
            <app-icon name="lucideTrash2" />{{ 'activities.form.delete' | translate }}
          </button>
        }
      </app-form-actions>
    </form>
  `,
})
export class ActivityFormPage {
  private readonly api = inject(ActivitiesService);
  private readonly companies = inject(CompaniesService);
  private readonly opportunities = inject(OpportunitiesService);
  private readonly session = inject(Session);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly document = inject(DOCUMENT);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly activityId = input<string>();
  /** `?empresa=<id>` y `?oportunidad=<id>`: alta desde una ficha; al guardar se vuelve allí. */
  readonly empresa = input<string>();
  readonly oportunidad = input<string>();
  protected readonly editing = computed(() => !!this.activityId());

  protected readonly form = this.fb.group({
    kind: this.fb.control<ActivityKind>('call', Validators.required),
    subject: ['', [Validators.required, Validators.maxLength(200)]],
    date: [localDate(new Date()), Validators.required],
    time: ['09:00', Validators.required],
    ownerId: [this.session.user()?.id ?? '', Validators.required],
    reminder: this.fb.control<ReminderChoice>('none'),
    companyId: [''],
    contactId: [''],
    opportunityId: [''],
    notes: ['', Validators.maxLength(4000)],
  });

  protected readonly saving = signal(false);
  protected readonly deleting = signal(false);
  protected readonly stale = signal(false);
  protected readonly loaded = signal<Activity | null>(null);
  protected readonly companyQuery = signal('');
  protected readonly companyName = signal('');
  private etag = '';
  private idempotencyKey = crypto.randomUUID();

  private readonly formEvents = toSignal(this.form.events);
  private readonly language = toSignal(this.translate.stream('activities.form.kind'));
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
      { value: '', label: this.translate.instant('activities.form.noContact') as string },
      ...(this.contacts.value() ?? []).map((contact) => ({
        value: contact.id,
        label: [contact.firstName, contact.lastName].filter(Boolean).join(' '),
      })),
    ];
  });

  private readonly companyOpportunities = rxResource({
    params: () => this.companyId() || undefined,
    stream: ({ params }) =>
      this.opportunities.listOpportunities({ companyId: params, status: 'all', limit: 50 }).pipe(
        map((page) => page.items),
        catchError(() => of([])),
      ),
  });
  protected readonly opportunityOptions = computed<SelectOption<string>[]>(() => {
    this.language();
    return [
      { value: '', label: this.translate.instant('activities.form.noOpportunity') as string },
      ...(this.companyOpportunities.value() ?? []).map((deal) => ({
        value: deal.id,
        label: deal.title,
      })),
    ];
  });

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

  protected readonly kindOptions = computed<SelectOption<ActivityKind>[]>(() => {
    this.language();
    return KINDS.map((kind) => ({
      value: kind,
      label: this.translate.instant(`activities.kinds.${kind}`) as string,
    }));
  });

  protected readonly reminderOptions = computed<SelectOption<ReminderChoice>[]>(() => {
    this.language();
    return (Object.keys(REMINDERS) as ReminderChoice[]).map((choice) => ({
      value: choice,
      label: this.translate.instant(`activities.form.reminders.${choice}`) as string,
    }));
  });

  constructor() {
    effect(() => {
      if (this.activityId()) {
        this.load();
      }
    });
    // Desde una ficha: la empresa (y la oportunidad) ya vienen puestas.
    effect(() => {
      const companyId = this.empresa();
      const opportunityId = this.oportunidad();
      if (this.activityId() || (!companyId && !opportunityId)) {
        return;
      }
      if (opportunityId) {
        this.opportunities
          .getOpportunity(opportunityId)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe((deal) => {
            this.companyName.set(deal.companyName);
            this.form.controls.companyId.setValue(deal.companyId);
            this.form.controls.opportunityId.setValue(deal.id);
          });
      } else if (companyId) {
        this.companies
          .getCompany(companyId)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe((company) => {
            this.companyName.set(company.name);
            this.form.controls.companyId.setValue(company.id);
          });
      }
    });
    // Otra empresa: el contacto y la oportunidad anteriores ya no valen.
    this.form.controls.companyId.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.form.controls.contactId.setValue('');
      this.form.controls.opportunityId.setValue('');
    });
  }

  protected load(): void {
    const id = this.activityId();
    if (!id) {
      return;
    }
    this.api
      .getActivity(id, { observe: 'response' })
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
    const id = this.activityId();
    const request: Observable<HttpResponse<Activity>> = id
      ? this.api.updateActivity(
          id,
          this.toInput(),
          { 'If-Match': this.etag },
          { observe: 'response', context: handles(412, 422) },
        )
      : this.api.createActivity(
          this.toInput(),
          { 'Idempotency-Key': this.idempotencyKey },
          { observe: 'response', context: handles(422) },
        );
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        this.saving.set(false);
        this.toasts.success(
          this.translate.instant('activities.form.saved', {
            subject: response.body?.subject ?? '',
          }) as string,
        );
        this.back();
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
        if (problem) {
          this.idempotencyKey = crypto.randomUUID();
        }
      },
    });
  }

  protected remove(): void {
    const id = this.activityId();
    if (!id || this.deleting()) {
      return;
    }
    this.deleting.set(true);
    this.api
      .deleteActivity(id, { 'If-Match': this.etag }, { context: handles(412) })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.toasts.success(this.translate.instant('activities.form.deleted') as string);
          this.back();
        },
        error: () => {
          this.deleting.set(false);
          this.stale.set(true);
        },
      });
  }

  /** Vuelve a la ficha de la que se vino o a la lista. */
  protected back(): void {
    const opportunityId = this.oportunidad();
    const companyId = this.empresa();
    void this.router.navigate(
      opportunityId
        ? ['/oportunidades', opportunityId]
        : companyId
          ? ['/empresas', companyId]
          : ['/actividades'],
    );
  }

  protected errorFor(path: string): string | null {
    this.formEvents();
    this.language();
    return controlErrorMessage(this.form.get(path), this.translate);
  }

  private apply(response: HttpResponse<Activity>): void {
    const activity = response.body;
    if (!activity) {
      return;
    }
    this.etag = response.headers.get('ETag') ?? '';
    this.loaded.set(activity);
    this.stale.set(false);
    this.companyName.set(activity.companyName ?? '');
    this.form.reset({
      kind: activity.kind,
      subject: activity.subject,
      date: localDate(activity.dueAt),
      time: localTime(activity.dueAt),
      ownerId: activity.ownerId,
      reminder: reminderChoice(activity.dueAt, activity.remindAt),
      companyId: activity.companyId ?? '',
      notes: activity.notes ?? '',
    });
    // reset() dispara el cambio de empresa, que borra contacto y oportunidad: se vuelven a poner.
    this.form.controls.contactId.setValue(activity.contactId ?? '');
    this.form.controls.opportunityId.setValue(activity.opportunityId ?? '');
  }

  private toInput(): ActivityInput {
    const value = this.form.getRawValue();
    const dueAt = toInstant(value.date, value.time);
    return {
      kind: value.kind,
      subject: value.subject.trim(),
      notes: value.notes.trim() || null,
      dueAt,
      remindAt: remindAtFor(dueAt, value.reminder),
      ownerId: value.ownerId,
      companyId: value.companyId || null,
      contactId: value.contactId || null,
      opportunityId: value.opportunityId || null,
    };
  }

  private focusFirstInvalid(): void {
    afterNextRender(
      () => this.document.querySelector<HTMLElement>('form [aria-invalid="true"]')?.focus(),
      { injector: this.injector },
    );
  }
}
