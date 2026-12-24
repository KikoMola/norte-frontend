import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  untracked,
} from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { type BankAccount, type BankAccountInput, BankAccountsService } from '../../api';
import { DateField, ISO_DATE } from '../../core/forms/date-field';
import { FormMessages } from '../../core/forms/form-messages';
import { FormSaver } from '../../core/forms/form-saver';
import { Detail } from '../../core/http/detail';
import { DetailState } from '../../core/http/detail-state';
import { handles } from '../../core/http/http-context';
import {
  injectFormatter,
  toContractNumber,
  toFieldNumber,
  todayIso,
} from '../../core/i18n/formatter';
import { Button } from '../../ui/button/button';
import { Checkbox } from '../../ui/checkbox/checkbox';
import { Field } from '../../ui/field/field';
import { FormActions } from '../../ui/form-actions/form-actions';
import { Input } from '../../ui/input/input';
import { PageHeader } from '../../ui/page-header/page-header';
import { Panel } from '../../ui/panel/panel';
import { Toasts } from '../../ui/toast/toast';
import { formatIban, toContractIban } from './treasury-format';

const SIGNED_AMOUNT = /^-?\d{1,15}([.,]\d{1,2})?$/;

/** Alta y edición de una cuenta bancaria, con el saldo del que se parte. */
@Component({
  selector: 'app-bank-account-form-page',
  imports: [
    Button,
    Checkbox,
    DateField,
    DetailState,
    Field,
    FormActions,
    FormMessages,
    Input,
    PageHeader,
    Panel,
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if (bankAccountId() && !detail.loaded()) {
      <app-detail-state
        [detail]="detail"
        [heading]="'treasury.banks.title' | translate"
        backLink="/tesoreria/bancos"
      />
    } @else {
      @let account = detail.value();
      <app-page-header
        [heading]="
          account
            ? ('treasury.banks.editTitle' | translate: { name: account.name })
            : ('treasury.banks.new' | translate)
        "
        [back]="account?.name ?? ('treasury.banks.title' | translate)"
        [backLink]="account ? ['/tesoreria/bancos', account.id] : '/tesoreria/bancos'"
      />
      <form
        class="flex max-w-[920px] flex-col gap-10"
        [formGroup]="form"
        (ngSubmit)="save()"
        novalidate
      >
        <app-form-messages [saver]="saver" (reload)="detail.reload()" />
        <app-panel split [heading]="'treasury.banks.account' | translate">
          <div class="grid grid-cols-2 gap-x-5 gap-y-4 max-[700px]:grid-cols-1">
            <app-field
              class="col-span-full"
              [label]="'treasury.banks.name' | translate"
              [hint]="'treasury.banks.nameHelp' | translate"
              [error]="saver.errorFor('name')"
              required
            >
              <input appInput formControlName="name" maxlength="100" />
            </app-field>
            <app-field
              [label]="'treasury.banks.iban' | translate"
              [error]="saver.errorFor('iban')"
              required
            >
              <input appInput formControlName="iban" maxlength="42" autocomplete="off" />
            </app-field>
            <app-field [label]="'treasury.banks.bic' | translate" [error]="saver.errorFor('bic')">
              <input appInput formControlName="bic" maxlength="11" autocomplete="off" />
            </app-field>
            <app-field
              class="col-span-full"
              [label]="'treasury.banks.creditorId' | translate"
              [hint]="'treasury.banks.creditorIdHelp' | translate"
              [error]="saver.errorFor('creditorId')"
            >
              <input appInput formControlName="creditorId" maxlength="35" autocomplete="off" />
            </app-field>
          </div>
        </app-panel>
        <app-panel
          split
          [heading]="'treasury.banks.opening' | translate"
          [description]="'treasury.banks.openingHelp' | translate"
        >
          <div class="grid grid-cols-2 gap-x-5 gap-y-4 max-[700px]:grid-cols-1">
            <app-field
              [label]="'treasury.banks.openingBalance' | translate"
              [error]="saver.errorFor('openingBalance')"
              required
            >
              <input
                appInput
                numeric
                inputmode="decimal"
                formControlName="openingBalance"
                maxlength="20"
              />
            </app-field>
            <app-date-field
              [control]="form.controls.openingDate"
              [label]="'treasury.banks.openingDate' | translate"
              [error]="saver.errorFor('openingDate')"
              required
            />
            @if (account) {
              <app-checkbox class="col-span-full" formControlName="archived">{{
                'treasury.banks.archive' | translate
              }}</app-checkbox>
            }
          </div>
        </app-panel>
        <app-form-actions split>
          <button appButton variant="primary" type="submit" [loading]="saver.saving()">
            {{ 'treasury.banks.save' | translate }}
          </button>
          <a appButton variant="ghost" routerLink="..">{{ 'common.cancel' | translate }}</a>
        </app-form-actions>
      </form>
    }
  `,
})
export class BankAccountFormPage {
  readonly bankAccountId = input<string>();

  private readonly api = inject(BankAccountsService);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  private readonly translate = inject(TranslateService);
  private readonly format = injectFormatter();

  protected readonly detail = new Detail<BankAccount>(this.bankAccountId, (id) =>
    this.api.getBankAccount(id, { observe: 'response', context: handles(404) }),
  );
  protected readonly form = inject(NonNullableFormBuilder).group({
    name: ['', [Validators.required, Validators.maxLength(100)]],
    iban: ['', Validators.required],
    bic: [''],
    creditorId: [''],
    openingBalance: ['0', [Validators.required, Validators.pattern(SIGNED_AMOUNT)]],
    openingDate: [todayIso(), [Validators.required, Validators.pattern(ISO_DATE)]],
    archived: [false],
  });
  protected readonly saver = new FormSaver(this.form, { 'bank_account.iban.duplicate': 'iban' });

  constructor() {
    effect(() => {
      const account = this.detail.value();
      if (account) {
        this.form.reset({
          name: account.name,
          iban: formatIban(account.iban),
          bic: account.bic ?? '',
          creditorId: account.creditorId ?? '',
          openingBalance: toFieldNumber(
            account.openingBalance.amount,
            untracked(this.format.language),
          ),
          openingDate: account.openingDate,
          archived: account.archived,
        });
        this.saver.stale.set(false);
      }
    });
  }

  protected save(): void {
    const current = this.detail.loaded();
    this.saver.submit(
      (key) =>
        current
          ? this.api.updateBankAccount(
              current.value.id,
              this.toInput(),
              { 'If-Match': current.etag },
              { context: handles(409, 412, 422) },
            )
          : this.api.createBankAccount(
              this.toInput(),
              { 'Idempotency-Key': key },
              { context: handles(409, 422) },
            ),
      (account) => {
        this.toasts.success(this.translate.instant('treasury.banks.saved', { name: account.name }));
        void this.router.navigate(['/tesoreria/bancos', account.id]);
      },
    );
  }

  private toInput(): BankAccountInput {
    const value = this.form.getRawValue();
    return {
      name: value.name.trim(),
      iban: toContractIban(value.iban),
      bic: toContractIban(value.bic) || null,
      creditorId: toContractIban(value.creditorId) || null,
      openingBalance: { amount: toContractNumber(value.openingBalance), currency: 'EUR' },
      openingDate: value.openingDate,
      archived: value.archived,
    };
  }
}
