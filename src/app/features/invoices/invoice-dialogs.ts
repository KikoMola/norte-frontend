import { HttpResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { type Invoice, InvoicesService } from '../../api';
import { applyServerErrors, controlErrorMessage } from '../../core/forms/server-errors';
import { handles, toProblem } from '../../core/http/http-context';
import { Button } from '../../ui/button/button';
import { Dialog, injectDialogClose, injectDialogData } from '../../ui/dialog/dialog';
import { Field } from '../../ui/field/field';
import { Input } from '../../ui/input/input';
import { Textarea } from '../../ui/textarea/textarea';

/** Lo que devuelven los diálogos: la factura actualizada y su nueva ETag. */
export interface InvoiceUpdate {
  invoice: Invoice;
  etag: string;
}

export const toUpdate = (response: HttpResponse<Invoice>): InvoiceUpdate => ({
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
        next: (response) => this.close(toUpdate(response)),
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
