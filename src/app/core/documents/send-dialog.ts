import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import type { Observable } from 'rxjs';

import { CompaniesService, type QuoteSendInput } from '../../api';
import { Button } from '../../ui/button/button';
import { Checkbox } from '../../ui/checkbox/checkbox';
import { Dialog, injectDialogClose, injectDialogData } from '../../ui/dialog/dialog';
import { Field } from '../../ui/field/field';
import { Input } from '../../ui/input/input';
import { Textarea } from '../../ui/textarea/textarea';
import { FormMessages } from '../forms/form-messages';
import { FormSaver } from '../forms/form-saver';

export interface SendRequest<R> {
  /** «Enviar el presupuesto P2026-00012», ya traducido. */
  heading: string;
  /** El cliente o proveedor: se propone su correo. */
  companyId: string;
  submit: (input: QuoteSendInput, idempotencyKey: string) => Observable<R>;
}

/** Enviar un presupuesto o un pedido de compra: por correo con el PDF, o solo darlo por enviado si va por otra vía. */
@Component({
  selector: 'app-send-dialog',
  imports: [
    Button,
    Checkbox,
    Dialog,
    Field,
    FormMessages,
    Input,
    ReactiveFormsModule,
    Textarea,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form [formGroup]="form" (ngSubmit)="send()" novalidate>
      <app-dialog [heading]="data.heading">
        <app-form-messages [saver]="saver" />
        <app-checkbox formControlName="byEmail">{{
          'documents.send.byEmail' | translate
        }}</app-checkbox>
        @if (byEmail()) {
          <app-field
            [label]="'documents.send.to' | translate"
            [error]="saver.errorFor('to')"
            required
          >
            <input appInput type="email" autocomplete="email" formControlName="to" />
          </app-field>
          <app-field
            [label]="'documents.send.message' | translate"
            [error]="saver.errorFor('message')"
          >
            <textarea appTextarea rows="4" maxlength="2000" formControlName="message"></textarea>
          </app-field>
        } @else {
          <p class="text-text-2">{{ 'documents.send.byHand' | translate }}</p>
        }
        <div dialogActions class="contents">
          <button appButton type="button" variant="ghost" (click)="close()">
            {{ 'common.cancel' | translate }}
          </button>
          <button appButton type="submit" variant="primary" [loading]="saver.saving()">
            {{ (byEmail() ? 'documents.send.submit' : 'documents.send.mark') | translate }}
          </button>
        </div>
      </app-dialog>
    </form>
  `,
})
export class SendDialog {
  protected readonly data = injectDialogData<SendRequest<unknown>>();
  protected readonly close = injectDialogClose<unknown>();

  protected readonly form = inject(NonNullableFormBuilder).group({
    byEmail: [true],
    to: ['', [Validators.required, Validators.email]],
    message: ['', Validators.maxLength(2000)],
  });
  protected readonly saver = new FormSaver(this.form);
  protected readonly byEmail = toSignal(this.form.controls.byEmail.valueChanges, {
    initialValue: true,
  });

  constructor() {
    const { to } = this.form.controls;
    this.form.controls.byEmail.valueChanges.subscribe((byEmail) =>
      byEmail ? to.enable() : to.disable(),
    );
    inject(CompaniesService)
      .getCompany(this.data.companyId)
      .subscribe((company) => {
        if (company.email && to.pristine) {
          to.setValue(company.email);
        }
      });
  }

  protected send(): void {
    const { byEmail, to, message } = this.form.getRawValue();
    this.saver.submit(
      (key) =>
        this.data.submit(
          byEmail
            ? { byEmail, to: to.trim(), message: message.trim() || null }
            : { byEmail: false },
          key,
        ),
      (result) => this.close(result),
    );
  }
}
