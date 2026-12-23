import { type WritableSignal, computed, effect, linkedSignal, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import type { Observable } from 'rxjs';

import type { PageInfo } from '../../api';
import type { DataTableStatus } from '../../ui/data-table/data-table';
import { toProblem } from '../http/http-context';

const PAGE_SIZE = 25;
const SEARCH_DEBOUNCE_MS = 300;

export interface CursorListParams<F extends string> {
  q?: string;
  status: F;
  cursor?: string;
  limit: number;
}

/**
 * Estado de un listado con búsqueda, filtro y paginación por cursor. Un cursor solo vale para la búsqueda y el filtro
 * con los que se obtuvo: al cambiar cualquiera (o lo que lea `extra`), se vuelve a la primera página sin pedir dos
 * veces. Se crea en un contexto de inyección (un campo del componente).
 *
 *   protected readonly list = new CursorList<QuoteSummary, ListQuotesStatus>('open', (p) => this.api.listQuotes(p));
 */
export class CursorList<T, F extends string = string> {
  readonly searchText = signal('');
  readonly query = signal('');
  readonly filter: WritableSignal<F>;

  /** Pila de cursores: el último es el de la página actual (null = primera página). */
  private readonly cursors = linkedSignal<unknown, (string | null)[]>({
    source: () => [this.query(), this.filter(), this.extra?.()],
    computation: () => [null],
  });

  private readonly resource = rxResource({
    params: () => ({
      q: this.query() || undefined,
      status: this.filter(),
      cursor: this.cursors().at(-1) ?? undefined,
      limit: PAGE_SIZE,
      extra: this.extra?.(),
    }),
    stream: ({ params: { q, status, cursor, limit } }) =>
      this.load({ q, status, cursor, limit } as CursorListParams<F>),
  });

  readonly rows = computed(() => (this.resource.hasValue() ? this.resource.value().items : []));
  private readonly nextCursor = computed(() =>
    this.resource.hasValue() ? (this.resource.value().pageInfo.nextCursor ?? null) : null,
  );
  readonly hasNext = computed(() => !!this.nextCursor());
  readonly hasPrevious = computed(() => this.cursors().length > 1);
  readonly status = computed<DataTableStatus>(() =>
    this.resource.isLoading() ? 'loading' : this.resource.error() ? 'error' : 'ready',
  );
  readonly traceId = computed(() => toProblem(this.resource.error())?.traceId);

  constructor(
    filter: F,
    private readonly load: (
      params: CursorListParams<F>,
    ) => Observable<{ items: T[]; pageInfo: PageInfo }>,
    /** Otras señales de las que depende la petición (un rango de fechas, un almacén…); `load` las lee. */
    private readonly extra?: () => unknown,
  ) {
    this.filter = signal(filter);
    effect((onCleanup) => {
      const text = this.searchText().trim();
      const timer = setTimeout(() => this.query.set(text), SEARCH_DEBOUNCE_MS);
      onCleanup(() => clearTimeout(timer));
    });
  }

  next(): void {
    const next = this.nextCursor();
    if (next) {
      this.cursors.update((cursors) => [...cursors, next]);
    }
  }

  previous(): void {
    this.cursors.update((cursors) => (cursors.length > 1 ? cursors.slice(0, -1) : cursors));
  }

  reload(): void {
    this.resource.reload();
  }
}
