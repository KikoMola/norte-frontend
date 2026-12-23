import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { FormArray, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { map } from 'rxjs';

import { PriceListsService, type ProductFamilyList } from '../../api';
import { Session } from '../../core/auth/session';
import { FormMessages } from '../../core/forms/form-messages';
import { FormSaver } from '../../core/forms/form-saver';
import { Detail, toLoaded } from '../../core/http/detail';
import { handles } from '../../core/http/http-context';
import { Button } from '../../ui/button/button';
import { FormActions } from '../../ui/form-actions/form-actions';
import { Field } from '../../ui/field/field';
import { Icon } from '../../ui/icon/icon';
import { Input } from '../../ui/input/input';
import { PageHeader } from '../../ui/page-header/page-header';
import { Toasts } from '../../ui/toast/toast';
import { CatalogNav } from './catalog-nav';

interface FamilyRow {
  id: string | null;
  productCount: number;
}

/** Familias del catálogo, que se guardan juntas: añadir, renombrar y quitar las que no tengan productos. */
@Component({
  selector: 'app-product-families-page',
  imports: [
    Button,
    CatalogNav,
    Field,
    FormActions,
    FormMessages,
    Icon,
    Input,
    PageHeader,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-page-header [heading]="'products.families.title' | translate" />
    <app-catalog-nav />

    <form
      class="flex max-w-[620px] flex-col gap-6"
      [formGroup]="form"
      (ngSubmit)="save()"
      novalidate
    >
      <p class="text-text-2">{{ 'products.families.description' | translate }}</p>
      <app-form-messages [saver]="saver" (reload)="detail.reload()" />
      @if (detail.loaded()) {
        @if (rows().length) {
          <ul class="flex flex-col divide-y divide-border border-y border-border">
            @for (row of rows(); track row; let i = $index) {
              <li
                class="grid grid-cols-[minmax(0,1fr)_110px_auto] items-start gap-3 py-2"
                [formGroup]="items.controls[i]!"
              >
                <app-field
                  labelHidden
                  [label]="'products.families.name' | translate: { n: i + 1 }"
                  [error]="saver.errorFor('items.' + i + '.name')"
                >
                  <input appInput formControlName="name" maxlength="60" />
                </app-field>
                <span class="num flex h-9 items-center justify-end text-text-2">{{
                  (row.productCount === 1 ? 'products.families.one' : 'products.families.count')
                    | translate: { count: row.productCount }
                }}</span>
                @if (canEdit) {
                  <button
                    appButton
                    type="button"
                    variant="ghost"
                    iconOnly
                    [disabled]="row.productCount > 0"
                    [attr.aria-label]="
                      'products.families.remove'
                        | translate: { name: items.controls[i]!.value.name }
                    "
                    (click)="remove(i)"
                  >
                    <app-icon name="lucideTrash2" />
                  </button>
                }
              </li>
            }
          </ul>
        } @else {
          <p class="text-text-2">{{ 'products.families.empty' | translate }}</p>
        }
        @if (canEdit) {
          <div>
            <button appButton type="button" (click)="add()">
              <app-icon name="lucidePlus" />{{ 'products.families.add' | translate }}
            </button>
          </div>
          <app-form-actions>
            <button appButton variant="primary" type="submit" [loading]="saver.saving()">
              {{ 'products.families.save' | translate }}
            </button>
          </app-form-actions>
        }
      }
    </form>
  `,
})
export class ProductFamiliesPage {
  private readonly api = inject(PriceListsService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly toasts = inject(Toasts);
  private readonly translate = inject(TranslateService);
  protected readonly canEdit = inject(Session).can('product:edit');

  protected readonly detail = new Detail<ProductFamilyList>(
    () => 'all',
    () => this.api.listProductFamilies({ observe: 'response' }),
  );
  protected readonly items = new FormArray<ReturnType<ProductFamiliesPage['row']>>([]);
  protected readonly form = this.fb.group({ items: this.items });
  protected readonly saver = new FormSaver(this.form);
  /** Lo que no se edita de cada familia; en paralelo a los controles, es lo que repinta la lista. */
  protected readonly rows = signal<FamilyRow[]>([]);

  constructor() {
    effect(() => {
      const list = this.detail.value();
      if (list) {
        untracked(() => this.load(list));
      }
    });
  }

  protected add(): void {
    this.items.push(this.row(''));
    this.rows.update((rows) => [...rows, { id: null, productCount: 0 }]);
  }

  protected remove(index: number): void {
    this.items.removeAt(index);
    this.rows.update((rows) => rows.filter((_, i) => i !== index));
  }

  protected save(): void {
    this.saver.submit(
      () =>
        this.api
          .replaceProductFamilies(
            {
              items: this.items
                .getRawValue()
                .map(({ name }, i) => ({ id: this.rows()[i]!.id, name: name.trim() })),
            },
            { 'If-Match': this.detail.loaded()!.etag },
            { observe: 'response', context: handles(409, 412, 422) },
          )
          .pipe(map(toLoaded)),
      (saved) => {
        this.detail.loaded.set(saved);
        this.toasts.success(this.translate.instant('products.families.saved'));
      },
    );
  }

  private load(list: ProductFamilyList): void {
    this.items.clear();
    list.items.forEach((family) => this.items.push(this.row(family.name)));
    this.rows.set(list.items.map(({ id, productCount }) => ({ id, productCount })));
    this.saver.stale.set(false);
    if (!this.canEdit) {
      this.form.disable();
    }
  }

  private row(name: string) {
    return this.fb.group({ name: [name, [Validators.required, Validators.maxLength(60)]] });
  }
}
