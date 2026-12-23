import { HttpResponse } from 'msw';

import type { Problem, ValidationError } from '../../app/api';

/** Piezas comunes de los mocks: errores como los del backend, páginas con cursor y versiones para If-Match. */
export function problem(status: number, code: string, title: string, errors?: ValidationError[]) {
  const body: Problem = {
    type: `https://norte.dev/problems/${code.replace(/[._]/g, '-')}`,
    title,
    status,
    code,
    traceId: '00000000000000000000000000000000',
    ...(errors ? { errors } : {}),
  };
  return HttpResponse.json(body, {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  });
}

export const invalid = (...errors: ValidationError[]) =>
  problem(422, 'validation', 'Datos no válidos', errors);

export const stale = () =>
  problem(412, 'concurrency.precondition_failed', 'Otro usuario ha modificado este registro');

/** Una página de `items` según `cursor` y `limit` de la URL. */
export function page<T>(request: Request, items: T[]) {
  const params = new URL(request.url).searchParams;
  const limit = Number(params.get('limit') ?? 25);
  const cursor = params.get('cursor');
  const offset = cursor ? Number(atob(cursor)) : 0;
  const hasNext = offset + limit < items.length;
  return HttpResponse.json({
    items: items.slice(offset, offset + limit),
    pageInfo: { hasNext, nextCursor: hasNext ? btoa(String(offset + limit)) : null },
  });
}

/** Si alguno de los textos contiene lo buscado en `q`. */
export function matches(request: Request, ...texts: (string | null | undefined)[]): boolean {
  const q = (new URL(request.url).searchParams.get('q') ?? '').toLowerCase();
  return !q || texts.some((text) => (text ?? '').toLowerCase().includes(q));
}

export const param = (request: Request, name: string) =>
  new URL(request.url).searchParams.get(name) ?? undefined;

export const eur = (amount: number | string) => ({
  amount: Number(amount).toFixed(2),
  currency: 'EUR',
});

export const now = () => new Date().toISOString();
export const today = () => now().slice(0, 10);
export function daysFromToday(days: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Versión de cada recurso (por id) para ETag e If-Match. */
export class Versions {
  private readonly versions = new Map<string, number>();

  etag(id: string): string {
    return `"${this.versions.get(id) ?? 0}"`;
  }
  bump(id: string): void {
    this.versions.set(id, (this.versions.get(id) ?? 0) + 1);
  }
  isStale(request: Request, id: string): boolean {
    return request.headers.get('If-Match') !== this.etag(id);
  }
  respond<T extends { id: string }>(resource: T, status = 200) {
    return HttpResponse.json(resource as object, {
      status,
      headers: { ETag: this.etag(resource.id) },
    });
  }
}

/** Sustituye el recurso con el mismo id, o lo añade si es nuevo. */
export function put<T extends { id: string }>(list: T[], resource: T): T {
  const index = list.findIndex((candidate) => candidate.id === resource.id);
  if (index < 0) {
    list.push(resource);
  } else {
    list[index] = resource;
  }
  return resource;
}

export const pdf = (name: string) =>
  HttpResponse.json({
    url: `${location.origin}/mock-files/${name}`,
    expiresAt: new Date(Date.now() + 5 * 60_000).toISOString(),
  });
