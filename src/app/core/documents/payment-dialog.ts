import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { type Observable, catchError, map, of } from 'rxjs';

import { type InvoicePaymentInput, type Money, PaymentMethodsService } from '../../api';
import { Button } from '../../ui/button/button';
import { Dialog, injectDialogClose, injectDialogData } from '../../ui/dialog/dialog';
import { Field } from '../../ui/field/field';
import { Input } from '../../ui/input/input';
import { Select, type SelectOption } from '../../ui/select/select';
import { DateField, ISO_DATE } from '../forms/date-field';
import { FormMessages } from '../forms/form-messages';
import { FormSaver } from '../forms/form-saver';
import { injectFormatter, toContractNumber, toFieldNumber, todayIso } from '../i18n/formatter';

export interface PaymentRequest<R> {
  /** Entra dinero (un cobro) o sale (un pago): cambia los textos. */
  direction: 'receivable' | 'payable';
  outstanding: Money;
  paymentMethodId?: string | null;
  /** La petición, con `context: handles(409, 422)`; el diálogo se cierra con lo que devuelva. */
  submit: (input: InvoicePaymentInput, idempotencyKey: string) => Observable<R>;
}

/** Registrar un cobro o un pago. Propone hoy y el importe pendiente. */
@Component({
  selector: 'app-payment-dialog',
  imports: [
    Button,
    DateField,
    Dialog,
    Field,
    FormMessages,
    Input,
    ReactiveFormsModule,
    Select,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let texts = 'documents.payment.' + data.direction;
    <form [formGroup]="form" (ngSubmit)="save()" novalidate>
      <app-dialog
        [heading]="texts + '.title' | translate"
        [description]="texts + '.description' | translate: { outstanding }"
      >
        <app-form-messages [saver]="saver" />
        <app-date-field
          [control]="form.controls.paidOn"
          [label]="texts + '.date' | translate"
          [error]="saver.errorFor('paidOn')"
          required
        />
        <app-field
          [label]="'documents.payment.amount' | translate"
          [error]="saver.errorFor('amount')"
          required
        >
          <input appInput numeric inputmode="decimal" formControlName="amount" />
        </app-field>
        <app-field [label]="'documents.payment.method' | translate">
          <app-select formControlName="paymentMethodId" [options]="methodOptions()" />
        </app-field>
        <app-field [label]="'documents.payment.note' | translate" [error]="saver.errorFor('note')">
          <input appInput maxlength="500" formControlName="note" />
        </app-field>
        <div dialogActions class="contents">
          <button appButton type="button" variant="ghost" (click)="close()">
            {{ 'common.cancel' | translate }}
          </button>
          <button appButton type="submit" variant="primary" [loading]="saver.saving()">
            {{ 'documents.payment.submit' | translate }}
          </button>
        </div>
      </app-dialog>
    </form>
  `,
})
export class PaymentDialog {
  protected readonly data = injectDialogData<PaymentRequest<unknown>>();
  protected readonly close = injectDialogClose<unknown>();
  private readonly translate = inject(TranslateService);
  private readonly format = injectFormatter();

  protected readonly outstanding = this.format.money(this.data.outstanding);
  protected readonly form = inject(NonNullableFormBuilder).group({
    paidOn: [todayIso(), [Validators.required, Validators.pattern(ISO_DATE)]],
    amount: [
      toFieldNumber(this.data.outstanding.amount, this.format.language()),
      [Validators.required, Validators.pattern(/^\d{1,15}([.,]\d{1,2})?$/)],
    ],
    paymentMethodId: [this.data.paymentMethodId ?? ''],
    note: ['', Validators.maxLength(500)],
  });
  protected readonly saver = new FormSaver(this.form);

  protected readonly methodOptions = toSignal(
    inject(PaymentMethodsService)
      .listPaymentMethods()
      .pipe(
        map((list): SelectOption<string>[] => [
          { value: '', label: this.translate.instant('documents.payment.noMethod') as string },
          ...list.items.map((method) => ({ value: method.id, label: method.name })),
        ]),
        catchError(() => of([] as SelectOption<string>[])),
      ),
    { initialValue: [] },
  );

  protected save(): void {
    const value = this.form.getRawValue();
    this.saver.submit(
      (key) =>
        this.data.submit(
          {
            paidOn: value.paidOn,
            amount: { amount: toContractNumber(value.amount), currency: 'EUR' },
            paymentMethodId: value.paymentMethodId || null,
            note: value.note.trim() || null,
          },
          key,
        ),
      (result) => this.close(result),
    );
  }
}
