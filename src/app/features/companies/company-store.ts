import { Injectable, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';

import { CompaniesService } from '../../api';
import { handles } from '../../core/http/http-context';

/**
 * Empresa abierta en la ficha (paso 1.10) y sus contactos. La da la ficha a sus pestañas, que la leen sin volver a
 * pedirla; tras editar algo basta con recargar el recurso que cambió.
 */
@Injectable()
export class CompanyStore {
  private readonly api = inject(CompaniesService);

  readonly companyId = signal<string | null>(null);

  readonly company = rxResource({
    params: () => this.companyId() ?? undefined,
    stream: ({ params }) => this.api.getCompany(params, { context: handles(404) }),
  });

  readonly contacts = rxResource({
    params: () => this.companyId() ?? undefined,
    stream: ({ params }) => this.api.listCompanyContacts(params).pipe(map((list) => list.items)),
  });
}
