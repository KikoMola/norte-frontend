import { HttpResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, map, of } from 'rxjs';

import { type Invoice, InvoicesService, PaymentMethodsService } from '../../api';
import { applyServerErrors, controlErrorMessage } from '../../core/forms/server-errors';
import { handles, toProblem } from '../../core/http/http-context';
import { I18n } from '../../core/i18n/i18n';
import { formatMoney } from '../../core/i18n/format';
import { Button } from '../../ui/button/button';
import { DatePicker } from '../../ui/date-picker/date-picker';
import { Dialog, injectDialogClose, injectDialogData } from '../../ui/dialog/dialog';
import { Field } from '../../ui/field/field';
import { Input } from '../../ui/input/input';
import { Select, type SelectOption } from '../../ui/select/select';
import { Textarea } from '../../ui/textarea/textarea';
import { toContractNumber, toFieldNumber } from './invoice-format';

/** Lo que devuelven los diálogos: la factura actualizada y su nueva ETag. */
export interface InvoiceUpdate {
  invoice: Invoice;
  etag: string;
}

const result = (response: HttpResponse<Invoice>): InvoiceUpdate => ({
  invoice: response.body!,
  etag: response.headers.get('ETag') ?? '',
});

/** Enviar la factura emitida por correo con el PDF adjunto (paso 1.17). Por defecto, al correo del cliente. */
@Component({
  selector: 'app-send-invoice-dialog',
  imports: [Button, Dialog, Field, Input, ReactiveFormsModule, Textarea, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form [formGroup]="form" (ngSubmit)="send()" novalidate>
      <app-dialog
        [heading]="'invoices.send.title' | translate: { number: invoice.number }"
        [description]="'invoices.send.description' | translate"
      >
        <app-field [label]="'invoices.send.to' | translate" [error]="errorFor('to')" required>
          <input appInput type="email" autocomplete="email" formControlName="to" />
        </app-field>
        <app-field [label]="'invoices.send.message' | translate" [error]="errorFor('message')">
          <textarea appTextarea rows="4" maxlength="2000" formControlName="message"></textarea>
        </app-field>
        <div dialogActions class="contents">
          <button appButton type="button" variant="ghost" (click)="close()">
            {{ 'invoices.send.cancel' | translate }}
          </button>
          <button appButton type="submit" variant="primary" [loading]="sending()">
            {{ 'invoices.send.submit' | translate }}
          </button>
        </div>
      </app-dialog>
    </form>
  `,
})
export class SendInvoiceDialog {
  protected readonly invoice = injectDialogData<Invoice>();
  protected readonly close = injectDialogClose<InvoiceUpdate>();
  private readonly api = inject(InvoicesService);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly form = inject(NonNullableFormBuilder).group({
    to: [this.invoice.customer.email ?? '', [Validators.required, Validators.email]],
    message: ['', Validators.maxLength(2000)],
  });
  protected readonly sending = signal(false);
  /** Una por apertura del diálogo: repetir el envío tras un fallo de red no manda dos correos. */
  private readonly idempotencyKey = crypto.randomUUID();
  private readonly formEvents = toSignal(this.form.events);

  protected errorFor(path: string): string | null {
    this.formEvents();
    return controlErrorMessage(this.form.get(path), this.translate);
  }

  protected send(): void {
    if (this.sending()) {
      return;
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.sending.set(true);
    const { to, message } = this.form.getRawValue();
    this.api
      .sendInvoice(
        this.invoice.id,
        { to: to.trim(), message: message.trim() || null },
        { 'Idempotency-Key': this.idempotencyKey },
        { observe: 'response', context: handles(422) },
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => this.close(result(response)),
        error: (error: unknown) => {
          this.sending.set(false);
          const problem = toProblem(error);
          if (problem?.status === 422) {
            applyServerErrors(this.form, problem);
          }
        },
      });
  }
}

/** Registrar un cobro manual (paso 1.17). Propone hoy y el importe pendiente. */
@Component({
  selector: 'app-payment-dialog',
  imports: [Button, DatePicker, Dialog, Field, Input, ReactiveFormsModule, Select, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form [formGroup]="form" (ngSubmit)="save()" novalidate>
      <app-dialog
        [heading]="'invoices.payment.title' | translate"
        [description]="'invoices.payment.description' | translate: { outstanding: outstanding }"
      >
        <app-field
          [label]="'invoices.payment.paidOn' | translate"
          [error]="errorFor('paidOn')"
          required
        >
          <app-date-picker
            formControlName="paidOn"
            [openLabel]="'invoices.editor.openCalendar' | translate"
            [previousLabel]="'invoices.editor.previousMonth' | translate"
            [nextLabel]="'invoices.editor.nextMonth' | translate"
          />
        </app-field>
        <app-field
          [label]="'invoices.payment.amount' | translate"
          [error]="errorFor('amount')"
          required
        >
          <input appInput numeric inputmode="decimal" formControlName="amount" />
        </app-field>
        <app-field [label]="'invoices.payment.method' | translate">
          <app-select formControlName="paymentMethodId" [options]="methodOptions()" />
        </app-field>
        <app-field [label]="'invoices.payment.note' | translate" [error]="errorFor('note')">
          <input appInput maxlength="500" formControlName="note" />
        </app-field>
        <div dialogActions class="contents">
          <button appButton type="button" variant="ghost" (click)="close()">
            {{ 'invoices.payment.cancel' | translate }}
          </button>
          <button appButton type="submit" variant="primary" [loading]="saving()">
            {{ 'invoices.payment.submit' | translate }}
          </button>
        </div>
      </app-dialog>
    </form>
  `,
})
export class PaymentDialog {
  private readonly invoice = injectDialogData<Invoice>();
  protected readonly close = injectDialogClose<InvoiceUpdate>();
  private readonly api = inject(InvoicesService);
  private readonly translate = inject(TranslateService);
  private readonly i18n = inject(I18n);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly outstanding = formatMoney(
    this.invoice.totals.outstanding,
    this.i18n.current(),
  );
  protected readonly form = inject(NonNullableFormBuilder).group({
    paidOn: [
      new Date().toISOString().slice(0, 10),
      [Validators.required, Validators.pattern(/^\d{4}-\d{2}-\d{2}$/)],
    ],
    amount: [
      toFieldNumber(this.invoice.totals.outstanding.amount, this.i18n.current()),
      [Validators.required, Validators.pattern(/^\d{1,15}([.,]\d{1,2})?$/)],
    ],
    paymentMethodId: [this.invoice.paymentMethodId ?? ''],
    note: ['', Validators.maxLength(500)],
  });
  protected readonly saving = signal(false);
  /** Una por apertura del diálogo: reintentar tras un fallo de red no registra el cobro dos veces. */
  private readonly idempotencyKey = crypto.randomUUID();
  private readonly formEvents = toSignal(this.form.events);

  protected readonly methodOptions = toSignal(
    inject(PaymentMethodsService)
      .listPaymentMethods()
      .pipe(
        map((list): SelectOption<string>[] => [
          { value: '', label: this.translate.instant('invoices.payment.noMethod') as string },
          ...list.items.map((method) => ({ value: method.id, label: method.name })),
        ]),
        catchError(() => of([] as SelectOption<string>[])),
      ),
    { initialValue: [] },
  );

  protected errorFor(path: string): string | null {
    this.formEvents();
    return controlErrorMessage(this.form.get(path), this.translate);
  }

  protected save(): void {
    if (this.saving()) {
      return;
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    const value = this.form.getRawValue();
    this.api
      .collectInvoice(
        this.invoice.id,
        {
          paidOn: value.paidOn,
          amount: { amount: toContractNumber(value.amount), currency: 'EUR' },
          paymentMethodId: value.paymentMethodId || null,
          note: value.note.trim() || null,
        },
        { 'Idempotency-Key': this.idempotencyKey },
        { observe: 'response', context: handles(422) },
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => this.close(result(response)),
        error: (error: unknown) => {
          this.saving.set(false);
          const problem = toProblem(error);
          if (problem?.status === 422) {
            applyServerErrors(this.form, problem);
          }
        },
      });
  }
}
