import { ChangeDetectionStrategy, Component, booleanAttribute, input } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';

import { DatePicker } from '../../ui/date-picker/date-picker';
import { Field } from '../../ui/field/field';

export const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Campo de fecha con su etiqueta, su error y los textos del calendario. */
@Component({
  selector: 'app-date-field',
  imports: [DatePicker, Field, ReactiveFormsModule, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-field [label]="label()" [hint]="hint()" [error]="error()" [required]="required()">
      <app-date-picker
        [formControl]="control()"
        [openLabel]="'common.calendar.open' | translate"
        [previousLabel]="'common.calendar.previous' | translate"
        [nextLabel]="'common.calendar.next' | translate"
      />
    </app-field>
  `,
})
export class DateField {
  readonly control = input.required<FormControl<string>>();
  readonly label = input.required<string>();
  readonly hint = input<string>();
  readonly error = input<string | null>(null);
  readonly required = input(false, { transform: booleanAttribute });
}
