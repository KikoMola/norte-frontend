import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';

import { Button } from '../button/button';
import { Combobox, type ComboboxOption } from '../combobox/combobox';
import { Field } from '../field/field';
import { Icon } from '../icon/icon';
import { Input } from '../input/input';
import { Select, type SelectOption } from '../select/select';

/** Controles de una línea; los importes y porcentajes son texto («120,50»), como los escribe el usuario. */
export interface LineControls {
  productId: FormControl<string | null>;
  description: FormControl<string>;
  quantity: FormControl<string>;
  unit: FormControl<string>;
  unitPrice: FormControl<string>;
  discount: FormControl<string>;
  taxTypeId: FormControl<string>;
}

export type LineGroup = FormGroup<LineControls>;

/**
 * Editor de líneas de factura (paso 1.18). Cada línea es un grupo de campos con su etiqueta. Con sitio de sobra ocupa una
 * sola fila y las etiquetas solo se ven en la primera, como cabecera de tabla; en estrecho se reparte en varias. El producto se busca con app-combobox: el editor avisa de lo que se escribe (`productQuery`)
 * y de lo que se elige (`productPicked`), y quien lo usa rellena la línea. La base de cada línea la calcula el
 * servidor y llega ya formateada en `bases`.
 */
@Component({
  selector: 'app-line-editor',
  imports: [Button, Combobox, Field, Icon, Input, ReactiveFormsModule, Select, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: '@container flex flex-col gap-4' },
  template: `
    <p class="text-small text-text-2">{{ 'ui.lines.productHelp' | translate }}</p>
    @for (line of lines().controls; track line; let i = $index) {
      <fieldset
        class="grid grid-cols-2 items-start gap-3 border-b border-border pb-4 @min-[640px]:grid-cols-12 @min-[1000px]:grid-cols-[minmax(0,5fr)_minmax(0,7fr)_84px_88px_116px_72px_92px_136px] @min-[1000px]:gap-x-2"
        [class]="i > 0 ? '@min-[1000px]:[&_label]:sr-only' : ''"
        [formGroup]="line"
      >
        <legend class="sr-only">{{ 'ui.lines.line' | translate: { n: i + 1 } }}</legend>
        <app-field
          class="col-span-2 @min-[640px]:col-span-4 @min-[1000px]:col-span-1"
          [label]="'ui.lines.product' | translate"
        >
          <app-combobox
            formControlName="productId"
            [options]="productOptions()"
            [label]="line.controls.description.value"
            [placeholder]="'ui.lines.productPlaceholder' | translate"
            [emptyText]="'ui.lines.noProducts' | translate"
            [toggleLabel]="'ui.lines.showProducts' | translate"
            (query)="productQuery.emit($event)"
            (picked)="productPicked.emit({ index: i, option: $event })"
          />
        </app-field>
        <app-field
          class="col-span-2 @min-[640px]:col-span-8 @min-[1000px]:col-span-1"
          [label]="'ui.lines.description' | translate"
          [error]="errorFor()('lines.' + i + '.description')"
          required
        >
          <input appInput formControlName="description" maxlength="1000" />
        </app-field>
        <app-field
          class="@min-[640px]:col-span-2 @min-[1000px]:col-span-1"
          [label]="'ui.lines.quantity' | translate"
          [error]="errorFor()('lines.' + i + '.quantity')"
          required
        >
          <input appInput numeric inputmode="decimal" formControlName="quantity" />
        </app-field>
        <app-field
          class="@min-[640px]:col-span-2 @min-[1000px]:col-span-1"
          [label]="'ui.lines.unit' | translate"
          [error]="errorFor()('lines.' + i + '.unit')"
        >
          <app-select formControlName="unit" [options]="unitOptions()" />
        </app-field>
        <app-field
          class="@min-[640px]:col-span-2 @min-[1000px]:col-span-1"
          [label]="'ui.lines.unitPrice' | translate"
          [error]="errorFor()('lines.' + i + '.unitPrice')"
          required
        >
          <input appInput numeric inputmode="decimal" formControlName="unitPrice" />
        </app-field>
        <app-field
          [label]="'ui.lines.discount' | translate"
          [error]="errorFor()('lines.' + i + '.discount')"
        >
          <input appInput numeric inputmode="decimal" formControlName="discount" />
        </app-field>
        <app-field
          class="@min-[640px]:col-span-2 @min-[1000px]:col-span-1"
          [label]="'ui.lines.vat' | translate"
          [error]="errorFor()('lines.' + i + '.taxTypeId')"
        >
          <app-select formControlName="taxTypeId" [options]="vatOptions()" />
        </app-field>
        <div
          class="flex h-9 items-center justify-end gap-1 self-end @min-[640px]:col-span-3 @min-[1000px]:col-span-1 @min-[1000px]:self-start"
          [class.@min-[1000px]:mt-6]="i === 0"
        >
          <p class="num min-w-0 flex-1 text-right font-semibold" aria-live="polite">
            <span class="sr-only">{{ 'ui.lines.base' | translate }}</span>
            {{ bases()[i] ?? '—' }}
          </p>
          <button
            appButton
            type="button"
            variant="ghost"
            iconOnly
            [attr.aria-label]="'ui.lines.remove' | translate: { n: i + 1 }"
            (click)="remove.emit(i)"
          >
            <app-icon name="lucideTrash2" />
          </button>
        </div>
      </fieldset>
    } @empty {
      <p class="text-text-2">{{ 'ui.lines.empty' | translate }}</p>
    }
    <div>
      <button appButton type="button" (click)="add.emit()">
        <app-icon name="lucidePlus" />{{ 'ui.lines.add' | translate }}
      </button>
    </div>
  `,
})
export class LineEditor {
  readonly lines = input.required<FormArray<LineGroup>>();
  readonly productOptions = input<readonly ComboboxOption[]>([]);
  readonly unitOptions = input.required<readonly SelectOption<string>[]>();
  readonly vatOptions = input.required<readonly SelectOption<string>[]>();
  /** Base de cada línea, ya formateada; `null` mientras no se conoce. */
  readonly bases = input<readonly (string | null)[]>([]);
  /** Mensaje de error de una ruta del formulario (`lines.2.quantity`), o null. */
  readonly errorFor = input<(path: string) => string | null>(() => null);

  readonly productQuery = output<string>();
  readonly productPicked = output<{ index: number; option: ComboboxOption }>();
  readonly add = output<void>();
  readonly remove = output<number>();
}
