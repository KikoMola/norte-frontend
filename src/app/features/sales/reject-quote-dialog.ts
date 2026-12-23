import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { map } from 'rxjs';

import { type Quote, QuotesService } from '../../api';
import { FormMessages } from '../../core/forms/form-messages';
import { FormSaver } from '../../core/forms/form-saver';
import { type Loaded, toLoaded } from '../../core/http/detail';
import { handles } from '../../core/http/http-context';
import { Button } from '../../ui/button/button';
import { Dialog, injectDialogClose, injectDialogData } from '../../ui/dialog/dialog';
import { Field } from '../../ui/field/field';
import { Textarea } from '../../ui/textarea/textarea';

/** Anotar que el cliente ha rechazado el presupuesto y, si lo ha dicho, por qué. */
@Component({
  selector: 'app-reject-quote-dialog',
  imports: [Button, Dialog, Field, FormMessages, ReactiveFormsModule, Textarea, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form [formGroup]="form" (ngSubmit)="save()" novalidate>
      <app-dialog
        [heading]="'sales.quotes.rejectTitle' | translate: { number: data.value.number }"
        [description]="'sales.quotes.rejectBody' | translate"
      >
        <app-form-messages [saver]="saver" />
        <app-field
          [label]="'sales.quotes.rejectReason' | translate"
          [error]="saver.errorFor('reason')"
        >
          <textarea appTextarea rows="3" maxlength="500" formControlName="reason"></textarea>
        </app-field>
        <div dialogActions class="contents">
          <button appButton type="button" variant="ghost" (click)="close()">
            {{ 'common.cancel' | translate }}
          </button>
          <button appButton type="submit" variant="primary" [loading]="saver.saving()">
            {{ 'sales.quotes.reject' | translate }}
          </button>
        </div>
      </app-dialog>
    </form>
  `,
})
export class RejectQuoteDialog {
  protected readonly data = injectDialogData<Loaded<Quote>>();
  protected readonly close = injectDialogClose<Loaded<Quote>>();
  private readonly api = inject(QuotesService);
  protected readonly form = inject(NonNullableFormBuilder).group({
    reason: ['', Validators.maxLength(500)],
  });
  protected readonly saver = new FormSaver(this.form);

  protected save(): void {
    const reason = this.form.getRawValue().reason.trim() || null;
    this.saver.submit(
      () =>
        this.api
          .rejectQuote(
            this.data.value.id,
            { reason },
            { 'If-Match': this.data.etag },
            { observe: 'response', context: handles(409, 412, 422) },
          )
          .pipe(map(toLoaded)),
      (rejected) => this.close(rejected),
    );
  }
}
