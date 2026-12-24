import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';

import { type Account, AccountsService } from '../../api';
import { FormMessages } from '../../core/forms/form-messages';
import { FormSaver } from '../../core/forms/form-saver';
import type { Loaded } from '../../core/http/detail';
import { handles } from '../../core/http/http-context';
import { Button } from '../../ui/button/button';
import { Checkbox } from '../../ui/checkbox/checkbox';
import { Dialog, injectDialogClose, injectDialogData } from '../../ui/dialog/dialog';
import { Field } from '../../ui/field/field';
import { Input } from '../../ui/input/input';

/** Alta de una cuenta del plan, o cambio de nombre y archivado; el código no cambia nunca. */
@Component({
  selector: 'app-account-dialog',
  imports: [
    Button,
    Checkbox,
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
        [heading]="
          current
            ? ('accounting.accounts.editTitle' | translate: { code: current.value.code })
            : ('accounting.accounts.new' | translate)
        "
      >
        <app-form-messages [saver]="saver" />
        @if (!current) {
          <app-field
            [label]="'accounting.accounts.code' | translate"
            [hint]="'accounting.accounts.codeHelp' | translate"
            [error]="saver.errorFor('code')"
            required
          >
            <input
              appInput
              inputmode="numeric"
              autocomplete="off"
              maxlength="10"
              formControlName="code"
            />
          </app-field>
        }
        <app-field
          [label]="'accounting.accounts.name' | translate"
          [error]="saver.errorFor('name')"
          required
        >
          <input appInput maxlength="200" formControlName="name" />
        </app-field>
        @if (current && !current.value.automatic) {
          <app-checkbox formControlName="archived">{{
            'accounting.accounts.archive' | translate
          }}</app-checkbox>
          @if (saver.errorFor('archived'); as error) {
            <p class="text-small text-err" role="alert">{{ error }}</p>
          }
        }
        <div dialogActions class="contents">
          <button appButton type="button" variant="ghost" (click)="close()">
            {{ 'common.cancel' | translate }}
          </button>
          <button appButton type="submit" variant="primary" [loading]="saver.saving()">
            {{ 'accounting.accounts.save' | translate }}
          </button>
        </div>
      </app-dialog>
    </form>
  `,
})
export class AccountDialog {
  protected readonly current = injectDialogData<Loaded<Account> | undefined>();
  protected readonly close = injectDialogClose<Account>();
  private readonly api = inject(AccountsService);
  protected readonly form = inject(NonNullableFormBuilder).group({
    code: [this.current?.value.code ?? '', Validators.required],
    name: [this.current?.value.name ?? '', [Validators.required, Validators.maxLength(200)]],
    archived: [this.current?.value.archived ?? false],
  });
  protected readonly saver = new FormSaver(this.form);

  protected save(): void {
    const { code, name, archived } = this.form.getRawValue();
    this.saver.submit(
      (key) =>
        this.current
          ? this.api.updateAccount(
              this.current.value.id,
              { name: name.trim(), archived },
              { 'If-Match': this.current.etag },
              { context: handles(409, 412, 422) },
            )
          : this.api.createAccount(
              { code: code.trim(), name: name.trim() },
              { 'Idempotency-Key': key },
              { context: handles(409, 422) },
            ),
      (account) => this.close(account),
    );
  }
}
