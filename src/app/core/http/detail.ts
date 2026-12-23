import type { HttpResponse } from '@angular/common/http';
import { computed, linkedSignal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { type Observable, map } from 'rxjs';

import { toProblem } from './http-context';

/** Un recurso con la ETag que hace falta para cambiarlo (If-Match). */
export interface Loaded<T> {
  value: T;
  etag: string;
}

export const toLoaded = <T>(response: HttpResponse<T>): Loaded<T> => ({
  value: response.body!,
  etag: response.headers.get('ETag') ?? '',
});

/**
 * El recurso de una página de detalle. `loaded` se puede sustituir por lo que devuelve cada acción, sin volver a
 * pedirlo. Se crea en un contexto de inyección; mientras `id` no tenga valor, no pide nada.
 */
export class Detail<T> {
  private readonly resource = rxResource({
    params: () => this.id() ?? undefined,
    stream: ({ params }) => this.fetch(params).pipe(map(toLoaded)),
  });

  readonly loaded = linkedSignal<Loaded<T> | undefined>(() =>
    this.resource.hasValue() ? this.resource.value() : undefined,
  );
  readonly value = computed(() => this.loaded()?.value);
  readonly failed = computed(() => !!this.resource.error());
  readonly notFound = computed(() => toProblem(this.resource.error())?.status === 404);

  constructor(
    private readonly id: () => string | null | undefined,
    private readonly fetch: (id: string) => Observable<HttpResponse<T>>,
  ) {}

  reload(): void {
    this.resource.reload();
  }
}
