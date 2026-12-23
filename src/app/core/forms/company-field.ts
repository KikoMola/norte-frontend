import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, map, of } from 'rxjs';

import { CompaniesService, type Company } from '../../api';
import { Combobox, type ComboboxOption } from '../../ui/combobox/combobox';
import { Field } from '../../ui/field/field';

/** Buscar y elegir una empresa por nombre o NIF: solo las marcadas como cliente o como proveedor, según `role`. */
@Component({
  selector: 'app-company-field',
  imports: [Combobox, Field, ReactiveFormsModule, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-field [label]="label()" [error]="error()" [required]="required()">
      <app-combobox
        [formControl]="control()"
        [options]="options()"
        [label]="name()"
        [placeholder]="'common.company.placeholder' | translate"
        [emptyText]="'common.company.empty' | translate"
        [toggleLabel]="'common.company.toggle' | translate"
        (query)="query.set($event)"
      />
    </app-field>
  `,
})
export class CompanyField {
  private readonly companies = inject(CompaniesService);

  readonly control = input.required<FormControl<string | null>>();
  readonly party = input.required<'customer' | 'supplier'>();
  readonly label = input.required<string>();
  /** Nombre de la empresa ya elegida, para enseñarlo sin buscarla. */
  readonly name = input('');
  readonly error = input<string | null>(null);
  readonly required = input(false, { transform: booleanAttribute });

  protected readonly query = signal('');
  private readonly results = rxResource({
    params: () => ({ q: this.query(), party: this.party() }),
    stream: ({ params }) =>
      this.companies.listCompanies({ q: params.q || undefined, limit: 25 }).pipe(
        map((page) =>
          page.items.filter((company) =>
            params.party === 'customer' ? company.isCustomer : company.isSupplier,
          ),
        ),
        catchError(() => of([] as Company[])),
      ),
  });
  protected readonly options = computed<ComboboxOption[]>(() =>
    (this.results.value() ?? []).map((company) => ({
      value: company.id,
      label: company.name,
      detail: company.taxId,
    })),
  );
}
