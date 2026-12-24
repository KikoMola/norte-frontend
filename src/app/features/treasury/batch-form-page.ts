import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { map } from 'rxjs';

import { BankAccountsService, DirectDebitsService, DueItemsService } from '../../api';
import { DateField, ISO_DATE } from '../../core/forms/date-field';
import { FormMessages } from '../../core/forms/form-messages';
import { FormSaver } from '../../core/forms/form-saver';
import { handles } from '../../core/http/http-context';
import { addDays, injectFormatter, todayIso } from '../../core/i18n/formatter';
import { Alert } from '../../ui/alert/alert';
import { Button } from '../../ui/button/button';
import { Checkbox } from '../../ui/checkbox/checkbox';
import { Field } from '../../ui/field/field';
import { FormActions } from '../../ui/form-actions/form-actions';
import { PageHeader } from '../../ui/page-header/page-header';
import { Panel } from '../../ui/panel/panel';
import { Select, type SelectOption } from '../../ui/select/select';
import { Toasts } from '../../ui/toast/toast';

/** El banco pide recibir la remesa con algo de margen. */
const LEAD_DAYS = 3;
const MAX_ITEMS = 100;

/** Una remesa nueva: a qué cuenta, qué día y qué recibos de los que se pueden girar (cliente con mandato). */
@Component({
  selector: 'app-batch-form-page',
  imports: [
    Alert,
    Button,
    Checkbox,
    DateField,
    Field,
    FormActions,
    FormMessages,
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
      [heading]="'treasury.batches.new' | translate"
      [back]="'treasury.batches.title' | translate"
      backLink="/tesoreria/remesas"
    />
    <form
      class="flex max-w-[920px] flex-col gap-10"
      [formGroup]="form"
      (ngSubmit)="save()"
      novalidate
    >
      <app-form-messages [saver]="saver" />
      @if (accounts.hasValue() && !accountOptions().length) {
        <app-alert tone="warn" [heading]="'treasury.batches.noAccountTitle' | translate">
          {{ 'treasury.batches.noAccount' | translate }}
          <a alertActions appButton size="sm" routerLink="/tesoreria/bancos">{{
            'treasury.banks.title' | translate
          }}</a>
        </app-alert>
      }
      <app-panel split [heading]="'treasury.batches.charge' | translate">
        <div class="grid grid-cols-2 gap-x-5 gap-y-4 max-[700px]:grid-cols-1">
          <app-field
            [label]="'treasury.batches.account' | translate"
            [error]="saver.errorFor('bankAccountId')"
            required
          >
            <app-select formControlName="bankAccountId" [options]="accountOptions()" />
          </app-field>
          <app-date-field
            [control]="form.controls.chargeDate"
            [label]="'treasury.batches.chargeDate' | translate"
            [error]="saver.errorFor('chargeDate')"
            required
          />
        </div>
      </app-panel>

      <app-panel
        split
        [heading]="'treasury.batches.items' | translate"
        [description]="'treasury.batches.itemsHelp' | translate"
      >
        @if (items().length) {
          <ul class="flex flex-col divide-y divide-border border-y border-border">
            @for (item of items(); track item.id) {
              <li>
                <app-checkbox
                  class="w-full"
                  [checked]="chosen().has(item.id)"
                  (checkedChange)="toggle(item.id, $event)"
                >
                  <span class="min-w-0 flex-1 py-2">
                    <span class="num font-semibold">{{ item.invoice.number }}</span>
                    {{ item.party.name }}
                    <span class="num block text-small text-text-2">{{
                      'treasury.transactions.due' | translate: { date: format.date(item.dueDate) }
                    }}</span>
                  </span>
                  <span class="num">{{ format.money(item.outstanding) }}</span>
                </app-checkbox>
              </li>
            }
          </ul>
          <p class="num mt-4 flex justify-between gap-4 font-semibold" aria-live="polite">
            <span>{{ 'treasury.batches.chosen' | translate: { count: chosen().size } }}</span>
            <span>{{ total() }}</span>
          </p>
        } @else if (dueItems.isLoading()) {
          <p role="status" class="text-text-2">{{ 'common.loading' | translate }}</p>
        } @else {
          <p class="text-text-2">{{ 'treasury.batches.noItems' | translate }}</p>
        }
      </app-panel>

      <app-form-actions split>
        <button
          appButton
          variant="primary"
          type="submit"
          [disabled]="!chosen().size"
          [loading]="saver.saving()"
        >
          {{ 'treasury.batches.create' | translate }}
        </button>
        <a appButton variant="ghost" routerLink="/tesoreria/remesas">{{
          'common.cancel' | translate
        }}</a>
      </app-form-actions>
    </form>
  `,
})
export class BatchFormPage {
  private readonly api = inject(DirectDebitsService);
  private readonly bankAccounts = inject(BankAccountsService);
  private readonly dueItemsApi = inject(DueItemsService);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  private readonly translate = inject(TranslateService);
  protected readonly format = injectFormatter();

  protected readonly form = inject(NonNullableFormBuilder).group({
    bankAccountId: ['', Validators.required],
    chargeDate: [
      addDays(todayIso(), LEAD_DAYS),
      [Validators.required, Validators.pattern(ISO_DATE)],
    ],
  });
  protected readonly saver = new FormSaver(this.form);

  /** Solo sirven las cuentas con identificador de acreedor: sin él, el banco no acepta el fichero. */
  protected readonly accounts = rxResource({
    stream: () =>
      this.bankAccounts
        .listBankAccounts()
        .pipe(
          map((list) => list.items.filter((account) => !account.archived && account.creditorId)),
        ),
  });
  protected readonly accountOptions = computed<SelectOption<string>[]>(() =>
    (this.accounts.hasValue() ? this.accounts.value() : []).map((account) => ({
      value: account.id,
      label: account.name,
    })),
  );

  protected readonly dueItems = rxResource({
    stream: () =>
      this.dueItemsApi
        .listDueItems({ direction: 'receivable', status: 'open', limit: MAX_ITEMS })
        .pipe(map((page) => page.items.filter((item) => item.hasMandate && !item.batch))),
  });
  protected readonly items = computed(() =>
    this.dueItems.hasValue() ? this.dueItems.value() : [],
  );
  protected readonly chosen = signal<ReadonlySet<string>>(new Set());
  protected readonly total = computed(() => {
    const cents = this.items()
      .filter((item) => this.chosen().has(item.id))
      .reduce((sum, item) => sum + Math.round(Number(item.outstanding.amount) * 100), 0);
    return this.format.money({ amount: (cents / 100).toFixed(2), currency: 'EUR' });
  });

  constructor() {
    // Con una sola cuenta posible no hay nada que elegir; y se proponen los recibos domiciliados.
    effect(() => {
      const [first] = this.accountOptions();
      if (first && !this.form.controls.bankAccountId.value) {
        this.form.controls.bankAccountId.setValue(first.value);
      }
    });
    effect(() =>
      this.chosen.set(
        new Set(
          this.items()
            .filter((item) => item.means === 'direct_debit')
            .map((item) => item.id),
        ),
      ),
    );
  }

  protected toggle(id: string, checked: boolean | 'indeterminate'): void {
    this.chosen.update((chosen) => {
      const next = new Set(chosen);
      if (checked) {
        next.add(id);
      } else {
        next.delete(id);
      }
      return next;
    });
  }

  protected save(): void {
    this.saver.submit(
      (key) =>
        this.api.createDirectDebitBatch(
          { ...this.form.getRawValue(), dueItemIds: [...this.chosen()] },
          { 'Idempotency-Key': key },
          { context: handles(409, 422) },
        ),
      (batch) => {
        this.toasts.success(
          this.translate.instant('treasury.batches.created', { number: batch.number }),
        );
        void this.router.navigate(['/tesoreria/remesas', batch.id]);
      },
    );
  }
}
