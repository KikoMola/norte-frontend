import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';

import { type DirectDebitMandate, DirectDebitsService } from '../../api';
import { CompanyField } from '../../core/forms/company-field';
import { DateField, ISO_DATE } from '../../core/forms/date-field';
import { FormMessages } from '../../core/forms/form-messages';
import { FormSaver } from '../../core/forms/form-saver';
import { handles } from '../../core/http/http-context';
import { todayIso } from '../../core/i18n/formatter';
import { Button } from '../../ui/button/button';
import { Dialog, injectDialogClose } from '../../ui/dialog/dialog';
import { Field } from '../../ui/field/field';
import { Input } from '../../ui/input/input';
import { toContractIban } from './treasury-format';

/** Anotar el mandato firmado por un cliente: sin él no se le puede girar un recibo. */
@Component({
  selector: 'app-mandate-dialog',
  imports: [
    Button,
    CompanyField,
    DateField,
    Dialog,
    Field,
    FormMessages,
    Input,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form [formGroup]="form" (ngSubmit)="save()" novalidate>
      <app-dialog
        [heading]="'treasury.mandates.new' | translate"
        [description]="'treasury.mandates.newHelp' | translate"
      >
        <app-form-messages [saver]="saver" />
        <app-company-field
          party="customer"
          [control]="form.controls.companyId"
          [label]="'treasury.mandates.customer' | translate"
          [error]="saver.errorFor('companyId')"
          required
        />
        <app-field
          [label]="'treasury.mandates.iban' | translate"
          [error]="saver.errorFor('iban')"
          required
        >
          <input appInput formControlName="iban" maxlength="42" autocomplete="off" />
        </app-field>
        <div class="grid grid-cols-2 gap-4 max-[480px]:grid-cols-1">
          <app-field
            [label]="'treasury.mandates.reference' | translate"
            [error]="saver.errorFor('reference')"
            required
          >
            <input appInput formControlName="reference" maxlength="35" autocomplete="off" />
          </app-field>
          <app-date-field
            [control]="form.controls.signedOn"
            [label]="'treasury.mandates.signedOn' | translate"
            [error]="saver.errorFor('signedOn')"
            required
          />
        </div>
        <div dialogActions class="contents">
          <button appButton type="button" variant="ghost" (click)="close()">
            {{ 'common.cancel' | translate }}
          </button>
          <button appButton type="submit" variant="primary" [loading]="saver.saving()">
            {{ 'treasury.mandates.save' | translate }}
          </button>
        </div>
      </app-dialog>
    </form>
  `,
})
export class MandateDialog {
  protected readonly close = injectDialogClose<DirectDebitMandate>();
  private readonly api = inject(DirectDebitsService);
  private readonly fb = inject(NonNullableFormBuilder);
  protected readonly form = this.fb.group({
    companyId: this.fb.control<string | null>(null, Validators.required),
    iban: ['', Validators.required],
    reference: ['', [Validators.required, Validators.maxLength(35)]],
    signedOn: [todayIso(), [Validators.required, Validators.pattern(ISO_DATE)]],
  });
  protected readonly saver = new FormSaver(this.form, {
    'mandate.reference.duplicate': 'reference',
  });

  protected save(): void {
    const { companyId, iban, reference, signedOn } = this.form.getRawValue();
    this.saver.submit(
      (key) =>
        this.api.createDirectDebitMandate(
          {
            companyId: companyId!,
            iban: toContractIban(iban),
            reference: reference.trim(),
            signedOn,
          },
          { 'Idempotency-Key': key },
          { context: handles(409, 422) },
        ),
      (mandate) => this.close(mandate),
    );
  }
}
