import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import {
  type AbstractControl,
  FormArray,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import type { Observable } from 'rxjs';

import type { GoodsReceiptInput, ProductUnit } from '../../api';
import { Button } from '../../ui/button/button';
import { Dialog, injectDialogClose, injectDialogData } from '../../ui/dialog/dialog';
import { Field } from '../../ui/field/field';
import { Input } from '../../ui/input/input';
import { DateField, ISO_DATE } from '../forms/date-field';
import { FormMessages } from '../forms/form-messages';
import { FormSaver } from '../forms/form-saver';
import { injectFormatter, toContractNumber, toFieldQuantity, todayIso } from '../i18n/formatter';

export interface FulfilRequest<R> {
  /** Entregar un pedido de venta o recibir uno de compra. */
  kind: 'delivery' | 'receipt';
  /** Número del pedido, para el título. */
  number: string;
  /** Solo las líneas con algo pendiente. */
  lines: readonly { id: string; description: string; unit: ProductUnit; pending: string }[];
  submit: (input: GoodsReceiptInput, idempotencyKey: string) => Observable<R>;
}

/**
 * Anotar lo que se entrega o se recibe de un pedido. Propone todo lo pendiente; se baja la cantidad de lo que no va, y
 * con cero la línea se queda fuera.
 */
@Component({
  selector: 'app-fulfil-dialog',
  imports: [
    Button,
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
    @let texts = 'documents.fulfil.' + data.kind;
    <form [formGroup]="form" (ngSubmit)="save()" novalidate>
      <app-dialog
        [heading]="texts + '.title' | translate: { number: data.number }"
        [description]="'documents.fulfil.description' | translate"
      >
        <app-form-messages [saver]="saver" />
        <ul
          class="flex flex-col divide-y divide-border border-y border-border"
          formArrayName="lines"
        >
          @for (line of data.lines; track line.id; let i = $index) {
            <li
              class="grid grid-cols-[minmax(0,1fr)_120px] items-start gap-4 py-3"
              [formGroupName]="i"
            >
              <p class="flex min-w-0 flex-col self-center">
                <span class="line-clamp-2">{{ line.description }}</span>
                <span class="num text-small text-text-2">{{
                  'documents.fulfil.pending'
                    | translate
                      : {
                          quantity: format.number(line.pending),
                          unit: 'documents.units.' + line.unit | translate,
                        }
                }}</span>
              </p>
              <app-field
                class="[&_label]:sr-only"
                [label]="'documents.fulfil.quantityOf' | translate: { name: line.description }"
                [error]="saver.errorFor('lines.' + i + '.quantity')"
              >
                <input appInput numeric inputmode="decimal" formControlName="quantity" />
              </app-field>
            </li>
          }
        </ul>
        <app-date-field
          [control]="form.controls.date"
          [label]="texts + '.date' | translate"
          [error]="saver.errorFor('date')"
          required
        />
        @if (data.kind === 'receipt') {
          <app-field
            [label]="'documents.fulfil.supplierReference' | translate"
            [error]="saver.errorFor('supplierReference')"
          >
            <input appInput maxlength="60" formControlName="supplierReference" />
          </app-field>
        }
        <app-field [label]="'documents.fulfil.notes' | translate" [error]="saver.errorFor('notes')">
          <input appInput maxlength="1000" formControlName="notes" />
        </app-field>
        <div dialogActions class="contents">
          <button appButton type="button" variant="ghost" (click)="close()">
            {{ 'common.cancel' | translate }}
          </button>
          <button appButton type="submit" variant="primary" [loading]="saver.saving()">
            {{ texts + '.submit' | translate }}
          </button>
        </div>
      </app-dialog>
    </form>
  `,
})
export class FulfilDialog {
  protected readonly data = injectDialogData<FulfilRequest<unknown>>();
  protected readonly close = injectDialogClose<unknown>();
  protected readonly format = injectFormatter();
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly form = this.fb.group({
    date: [todayIso(), [Validators.required, Validators.pattern(ISO_DATE)]],
    supplierReference: ['', Validators.maxLength(60)],
    notes: ['', Validators.maxLength(1000)],
    lines: new FormArray(
      this.data.lines.map((line) =>
        this.fb.group({
          quantity: [
            toFieldQuantity(line.pending, this.format.language()),
            [
              Validators.required,
              Validators.pattern(/^\d{1,15}([.,]\d{1,4})?$/),
              // Se comprueba aquí porque las líneas a cero no se envían y el servidor las numeraría de otra forma.
              (control: AbstractControl<string>) =>
                Number(toContractNumber(control.value)) > Number(line.pending)
                  ? { exceeds: true }
                  : null,
            ],
          ],
        }),
      ),
    ),
  });
  protected readonly saver = new FormSaver(this.form);

  protected save(): void {
    const value = this.form.getRawValue();
    this.saver.submit(
      (key) =>
        this.data.submit(
          {
            receivedOn: value.date,
            supplierReference: value.supplierReference.trim() || null,
            notes: value.notes.trim() || null,
            lines: value.lines
              .map((line, i) => ({
                orderLineId: this.data.lines[i].id,
                quantity: toContractNumber(line.quantity),
              }))
              .filter((line) => Number(line.quantity) > 0),
          },
          key,
        ),
      (result) => this.close(result),
    );
  }
}
