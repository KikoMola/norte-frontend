import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { CompaniesService, type Quote, type QuoteInput, QuotesService } from '../../api';
import { DocumentLines } from '../../core/documents/document-lines';
import { DocumentLinesPanel } from '../../core/documents/document-lines-panel';
import { CompanyField } from '../../core/forms/company-field';
import { DateField, ISO_DATE } from '../../core/forms/date-field';
import { FormMessages } from '../../core/forms/form-messages';
import { FormSaver } from '../../core/forms/form-saver';
import { Detail } from '../../core/http/detail';
import { DetailState } from '../../core/http/detail-state';
import { handles } from '../../core/http/http-context';
import { addDays, todayIso } from '../../core/i18n/formatter';
import { Button } from '../../ui/button/button';
import { Checkbox } from '../../ui/checkbox/checkbox';
import { Field } from '../../ui/field/field';
import { PageHeader } from '../../ui/page-header/page-header';
import { Panel } from '../../ui/panel/panel';
import { Textarea } from '../../ui/textarea/textarea';
import { Toasts } from '../../ui/toast/toast';

const VALIDITY_DAYS = 30;

/**
 * Alta y edición de un presupuesto. Desde una oportunidad llega con su cliente puesto
 * (`/presupuestos/nuevo?oportunidad=…&cliente=…`) y queda enlazado a ella.
 */
@Component({
  selector: 'app-quote-editor-page',
  imports: [
    Button,
    Checkbox,
    CompanyField,
    DateField,
    DetailState,
    DocumentLinesPanel,
    Field,
    FormMessages,
    PageHeader,
    Panel,
    ReactiveFormsModule,
    Textarea,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if (quoteId() && !detail.loaded()) {
      <app-detail-state
        [detail]="detail"
        [heading]="'sales.quotes.title' | translate"
        backLink="/presupuestos"
      />
    } @else {
      @let quote = detail.value();
      <app-page-header
        [heading]="
          quote
            ? ('sales.quotes.editTitle' | translate: { number: quote.number })
            : ('sales.quotes.new' | translate)
        "
        [back]="quote?.number ?? ('sales.quotes.title' | translate)"
        [backLink]="quote ? ['/presupuestos', quote.id] : '/presupuestos'"
      >
        <button
          appButton
          variant="primary"
          type="submit"
          form="quote-form"
          [loading]="saver.saving()"
        >
          {{ 'sales.quotes.save' | translate }}
        </button>
      </app-page-header>

      <form
        id="quote-form"
        class="flex flex-col gap-10"
        [formGroup]="form"
        (ngSubmit)="save()"
        novalidate
      >
        <app-form-messages [saver]="saver" (reload)="detail.reload()" />

        <app-panel [heading]="'documents.data' | translate">
          <div
            class="grid grid-cols-[minmax(0,2fr)_repeat(2,minmax(0,1fr))] gap-x-5 gap-y-4 max-[900px]:grid-cols-2 max-[640px]:grid-cols-1"
          >
            <app-company-field
              class="max-[900px]:col-span-full"
              party="customer"
              [control]="form.controls.customerId"
              [name]="customerName()"
              [label]="'sales.customer' | translate"
              [error]="saver.errorFor('customerId')"
              required
            />
            <app-date-field
              [control]="form.controls.issueDate"
              [label]="'sales.quotes.issueDate' | translate"
              [error]="saver.errorFor('issueDate')"
              required
            />
            <app-date-field
              [control]="form.controls.validUntil"
              [label]="'sales.quotes.validUntil' | translate"
              [error]="saver.errorFor('validUntil')"
              required
            />
            <app-checkbox class="col-span-full" formControlName="equivalenceSurcharge">{{
              'documents.equivalenceSurcharge' | translate
            }}</app-checkbox>
          </div>
        </app-panel>

        <app-document-lines [lines]="documentLines" [errorFor]="saver.errorFor" />

        <app-panel [heading]="'documents.notes' | translate">
          <app-field
            class="max-w-[720px]"
            [label]="'documents.notesHelp' | translate"
            [error]="saver.errorFor('notes')"
          >
            <textarea appTextarea formControlName="notes" rows="3" maxlength="1000"></textarea>
          </app-field>
          <p class="mt-4 text-small text-text-2">{{ 'documents.totalsOnSave' | translate }}</p>
        </app-panel>
      </form>
    }
  `,
})
export class QuoteEditorPage {
  private readonly api = inject(QuotesService);
  private readonly companies = inject(CompaniesService);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  private readonly translate = inject(TranslateService);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly quoteId = input<string>();
  /** Parámetros de la URL: la oportunidad de la que sale y su cliente. */
  readonly oportunidad = input<string>();
  readonly cliente = input<string>();

  protected readonly detail = new Detail<Quote>(this.quoteId, (id) =>
    this.api.getQuote(id, { observe: 'response', context: handles(404) }),
  );
  private readonly prefilled = new Detail(
    () => (this.quoteId() ? undefined : this.cliente()),
    (id) => this.companies.getCompany(id, { observe: 'response' }),
  );

  protected readonly documentLines: DocumentLines = new DocumentLines({
    customerId: () => this.form.controls.customerId.value,
  });
  protected readonly form = this.fb.group({
    customerId: this.fb.control<string | null>(null, Validators.required),
    issueDate: [todayIso(), [Validators.required, Validators.pattern(ISO_DATE)]],
    validUntil: [
      addDays(todayIso(), VALIDITY_DAYS),
      [Validators.required, Validators.pattern(ISO_DATE)],
    ],
    equivalenceSurcharge: [false],
    notes: ['', Validators.maxLength(1000)],
    lines: this.documentLines.lines,
  });
  protected readonly saver = new FormSaver(this.form);

  protected readonly customerName = computed(
    () => this.detail.value()?.customer.name ?? this.prefilled.value()?.name ?? '',
  );

  constructor() {
    effect(() => {
      const quote = this.detail.value();
      if (quote) {
        this.form.patchValue({
          customerId: quote.customer.id,
          issueDate: quote.issueDate,
          validUntil: quote.validUntil,
          equivalenceSurcharge: quote.equivalenceSurcharge,
          notes: quote.notes ?? '',
        });
        this.documentLines.load(quote.lines);
        this.saver.stale.set(false);
      }
    });
    effect(() => {
      if (!this.quoteId() && this.documentLines.ready() && !this.documentLines.lines.length) {
        this.documentLines.add();
      }
    });
    effect(() => {
      const customer = this.prefilled.value();
      if (customer) {
        this.form.controls.customerId.setValue(customer.id);
      }
    });
  }

  protected save(): void {
    const current = this.detail.loaded();
    this.saver.submit(
      (key) =>
        current
          ? this.api.updateQuote(
              current.value.id,
              this.toInput(current.value.opportunityId),
              { 'If-Match': current.etag },
              { context: handles(409, 412, 422) },
            )
          : this.api.createQuote(
              this.toInput(this.oportunidad()),
              { 'Idempotency-Key': key },
              { context: handles(409, 422) },
            ),
      (quote) => {
        this.toasts.success(this.translate.instant('sales.quotes.saved', { number: quote.number }));
        void this.router.navigate(['/presupuestos', quote.id]);
      },
    );
  }

  private toInput(opportunityId: string | null | undefined): QuoteInput {
    const value = this.form.getRawValue();
    return {
      customerId: value.customerId!,
      issueDate: value.issueDate,
      validUntil: value.validUntil,
      opportunityId: opportunityId ?? null,
      equivalenceSurcharge: value.equivalenceSurcharge,
      notes: value.notes.trim() || null,
      lines: this.documentLines.toInput(),
    };
  }
}
