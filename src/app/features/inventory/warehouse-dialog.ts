import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';

import { type Warehouse, WarehousesService } from '../../api';
import { FormMessages } from '../../core/forms/form-messages';
import { FormSaver } from '../../core/forms/form-saver';
import type { Loaded } from '../../core/http/detail';
import { handles } from '../../core/http/http-context';
import { Button } from '../../ui/button/button';
import { Checkbox } from '../../ui/checkbox/checkbox';
import { Dialog, injectDialogClose, injectDialogData } from '../../ui/dialog/dialog';
import { Field } from '../../ui/field/field';
import { Input } from '../../ui/input/input';

/** Alta y edición de un almacén. */
@Component({
  selector: 'app-warehouse-dialog',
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
            ? ('inventory.warehouses.editTitle' | translate: { name: current.value.name })
            : ('inventory.warehouses.new' | translate)
        "
      >
        <app-form-messages [saver]="saver" />
        <app-field
          [label]="'inventory.warehouses.name' | translate"
          [error]="saver.errorFor('name')"
          required
        >
          <input appInput maxlength="100" formControlName="name" />
        </app-field>
        <app-field
          [label]="'inventory.warehouses.address' | translate"
          [error]="saver.errorFor('address')"
        >
          <input appInput maxlength="300" formControlName="address" />
        </app-field>
        <div class="flex flex-col">
          <app-checkbox formControlName="isDefault">{{
            'inventory.warehouses.makeDefault' | translate
          }}</app-checkbox>
          @if (current) {
            <app-checkbox formControlName="archived">{{
              'inventory.warehouses.archive' | translate
            }}</app-checkbox>
          }
          @if (saver.errorFor('isDefault') ?? saver.errorFor('archived'); as error) {
            <p class="text-small text-err" role="alert">{{ error }}</p>
          }
        </div>
        <div dialogActions class="contents">
          <button appButton type="button" variant="ghost" (click)="close()">
            {{ 'common.cancel' | translate }}
          </button>
          <button appButton type="submit" variant="primary" [loading]="saver.saving()">
            {{ 'inventory.warehouses.save' | translate }}
          </button>
        </div>
      </app-dialog>
    </form>
  `,
})
export class WarehouseDialog {
  protected readonly current = injectDialogData<Loaded<Warehouse> | undefined>();
  protected readonly close = injectDialogClose<Warehouse>();
  private readonly api = inject(WarehousesService);
  protected readonly form = inject(NonNullableFormBuilder).group({
    name: [this.current?.value.name ?? '', [Validators.required, Validators.maxLength(100)]],
    address: [this.current?.value.address ?? '', Validators.maxLength(300)],
    isDefault: [this.current?.value.isDefault ?? false],
    archived: [this.current?.value.archived ?? false],
  });
  protected readonly saver = new FormSaver(this.form);

  protected save(): void {
    const { name, address, ...flags } = this.form.getRawValue();
    const input = { name: name.trim(), address: address.trim() || null, ...flags };
    this.saver.submit(
      (key) =>
        this.current
          ? this.api.updateWarehouse(
              this.current.value.id,
              input,
              { 'If-Match': this.current.etag },
              { context: handles(409, 412, 422) },
            )
          : this.api.createWarehouse(
              input,
              { 'Idempotency-Key': key },
              { context: handles(409, 422) },
            ),
      (warehouse) => this.close(warehouse),
    );
  }
}
