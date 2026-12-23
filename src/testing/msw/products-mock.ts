import { HttpResponse, http } from 'msw';

import type { Problem, Product, ProductInput, ValidationError } from '../../app/api';
import { db } from './db';
import { VAT_GENERAL_ID } from './settings-seed';

/** Catálogo de ejemplo (paso 1.11), con el IVA general de la siembra. */
export function seedProducts(): Product[] {
  const product = (
    id: string,
    reference: string,
    name: string,
    kind: Product['kind'],
    unit: Product['unit'],
    amount: string,
  ): Product => ({
    id,
    kind,
    reference,
    name,
    description: null,
    unit,
    unitPrice: { amount, currency: 'EUR' },
    taxTypeId: VAT_GENERAL_ID,
    archived: false,
    createdAt: '2026-11-02T10:00:00Z',
    updatedAt: '2026-11-02T10:00:00Z',
  });
  return [
    product(
      '5e0c0000-0000-4000-8000-000000000001',
      'AZU-20',
      'Azulejo blanco 20×20',
      'product',
      'm2',
      '18.50',
    ),
    product(
      '5e0c0000-0000-4000-8000-000000000002',
      'HOR-01',
      'Hora de taller',
      'service',
      'hour',
      '45.00',
    ),
    product(
      '5e0c0000-0000-4000-8000-000000000003',
      'MANT-M',
      'Mantenimiento mensual',
      'service',
      'month',
      '120.00',
    ),
    product(
      '5e0c0000-0000-4000-8000-000000000004',
      'CEM-25',
      'Saco de cemento de 25 kg',
      'product',
      'unit',
      '6.80',
    ),
    product(
      '5e0c0000-0000-4000-8000-000000000005',
      'TUB-40',
      'Tubo de PVC de 40 mm',
      'product',
      'm',
      '3.25',
    ),
    product(
      '5e0c0000-0000-4000-8000-000000000006',
      'PIN-15',
      'Pintura plástica blanca de 15 l',
      'product',
      'unit',
      '54.90',
    ),
  ];
}

const API = '/api/v1/products';

function problem(status: number, code: string, title: string, errors?: ValidationError[]) {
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

const etag = (id: string) => `"${db.productVersions[id] ?? 0}"`;

/** Mismas reglas que el backend que ve la interfaz: obligatorios, IVA de clase IVA y referencia única. */
function validate(body: ProductInput): ValidationError[] {
  const errors: ValidationError[] = [];
  if (!body.reference?.trim()) {
    errors.push({ field: 'reference', code: 'required' });
  }
  if (!body.name?.trim()) {
    errors.push({ field: 'name', code: 'required' });
  }
  if (!/^\d{1,15}(\.\d{1,4})?$/.test(body.unitPrice?.amount ?? '')) {
    errors.push({ field: 'unitPrice', code: 'amount.invalid' });
  }
  if (!db.taxTypes.some((type) => type.id === body.taxTypeId && type.kind === 'vat')) {
    errors.push({ field: 'taxTypeId', code: 'product.tax_type.invalid' });
  }
  return errors;
}

function save(id: string, body: ProductInput, createdAt: string): Product {
  const saved: Product = {
    ...body,
    id,
    reference: body.reference.trim().toUpperCase(),
    name: body.name.trim(),
    description: body.description?.trim() || null,
    archived: !!body.archived,
    createdAt,
    updatedAt: new Date().toISOString(),
  };
  db.products = [...db.products.filter((p) => p.id !== id), saved];
  return saved;
}

const duplicate = (reference: string, id: string | null) =>
  db.products.some((p) => p.id !== id && p.reference === reference.trim().toUpperCase());

export const productHandlers = [
  // Cursor opaco: el desplazamiento en base64, como en empresas.
  http.get(API, ({ request }) => {
    const url = new URL(request.url);
    const q = (url.searchParams.get('q') ?? '').toLowerCase();
    const status = url.searchParams.get('status') ?? 'active';
    const limit = Number(url.searchParams.get('limit') ?? 25);
    const cursor = url.searchParams.get('cursor');
    const offset = cursor ? Number(atob(cursor)) : 0;
    const matching = db.products
      .filter((p) => status === 'all' || p.archived === (status === 'archived'))
      .filter(
        (p) => !q || p.name.toLowerCase().includes(q) || p.reference.toLowerCase().includes(q),
      )
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));
    const items = matching.slice(offset, offset + limit);
    const hasNext = offset + limit < matching.length;
    return HttpResponse.json({
      items,
      pageInfo: { hasNext, nextCursor: hasNext ? btoa(String(offset + limit)) : null },
    });
  }),

  http.post<never, ProductInput>(API, async ({ request }) => {
    const body = await request.json();
    const errors = validate(body);
    if (errors.length) {
      return problem(422, 'validation', 'Datos no válidos', errors);
    }
    if (duplicate(body.reference, null)) {
      return problem(
        409,
        'product.reference.duplicate',
        'Ya existe un producto con esa referencia',
      );
    }
    const saved = save(crypto.randomUUID(), body, new Date().toISOString());
    return HttpResponse.json(saved, {
      status: 201,
      headers: { ETag: '"0"', Location: `${API}/${saved.id}` },
    });
  }),

  http.get(`${API}/:id`, ({ params }) => {
    const found = db.products.find((p) => p.id === params['id']);
    return found
      ? HttpResponse.json(found, { headers: { ETag: etag(found.id) } })
      : problem(404, 'product.not_found', 'No existe el producto');
  }),

  http.put<{ id: string }, ProductInput>(`${API}/:id`, async ({ params, request }) => {
    const found = db.products.find((p) => p.id === params.id);
    if (!found) {
      return problem(404, 'product.not_found', 'No existe el producto');
    }
    if (request.headers.get('If-Match') !== etag(found.id)) {
      return problem(
        412,
        'concurrency.precondition_failed',
        'Otro usuario ha modificado este registro',
      );
    }
    const body = await request.json();
    const errors = validate(body);
    if (errors.length) {
      return problem(422, 'validation', 'Datos no válidos', errors);
    }
    if (duplicate(body.reference, found.id)) {
      return problem(
        409,
        'product.reference.duplicate',
        'Ya existe un producto con esa referencia',
      );
    }
    const saved = save(found.id, body, found.createdAt);
    db.productVersions[found.id] = (db.productVersions[found.id] ?? 0) + 1;
    return HttpResponse.json(saved, { headers: { ETag: etag(found.id) } });
  }),
];
