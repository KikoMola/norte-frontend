import { HttpResponse, http } from 'msw';

import type {
  AuditEventPage,
  Company,
  CompanyCreate,
  CompanyDuplicateList,
  CompanyPage,
  CompanySettingsUpdate,
  CompanyUpdate,
  Contact,
  ContactInput,
  ContactList,
  Problem,
} from '../../app/api';
import { isValidTaxId, normalizeTaxId } from '../../app/core/validation/tax-id';
import { accountingHandlers } from './accounting-mock';
import { db } from './db';
import { activityHandlers } from './activities-mock';
import { inventoryHandlers } from './inventory-mock';
import { invoiceHandlers } from './invoices-mock';
import { opportunityHandlers } from './opportunities-mock';
import { productHandlers } from './products-mock';
import { searchHandlers } from './search-mock';
import { purchasingHandlers } from './purchasing-mock';
import { salesHandlers } from './sales-mock';
import { settingsHandlers } from './settings-handlers';
import { treasuryHandlers } from './treasury-mock';

const API = '/api/v1';
const TRACE_ID = '00000000000000000000000000000000';
const ANA = { id: 'user-ana', name: 'Ana García' };

function problem(status: number, code: string, title: string, extra: Partial<Problem> = {}) {
  const body: Problem = {
    type: `https://norte.dev/problems/${code.replace(/[._]/g, '-')}`,
    title,
    status,
    code,
    traceId: TRACE_ID,
    ...extra,
  };
  return HttpResponse.json(body, {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  });
}

/**
 * Cursor opaco: desplazamiento y ordenación en base64. Como en el backend, un cursor usado con otra ordenación es un
 * 400 `request.invalid_parameter`.
 */
const encodeCursor = (offset: number, sort: string) => btoa(JSON.stringify({ offset, sort }));
function decodeCursor(cursor: string, sort: string): number | null {
  try {
    const decoded = JSON.parse(atob(cursor)) as { offset: number; sort: string };
    return decoded.sort === sort && Number.isInteger(decoded.offset) ? decoded.offset : null;
  } catch {
    return null;
  }
}

export const handlers = [
  ...accountingHandlers,
  ...inventoryHandlers,
  ...treasuryHandlers,
  ...settingsHandlers,
  ...purchasingHandlers,
  ...salesHandlers,
  ...productHandlers,
  ...invoiceHandlers,
  ...opportunityHandlers,
  ...activityHandlers,
  ...searchHandlers,
  http.get(`${API}/me`, () =>
    db.me
      ? HttpResponse.json(db.me)
      : problem(401, 'auth.unauthenticated', 'Necesitas iniciar sesión'),
  ),

  http.get(`${API}/companies`, ({ request }) => {
    if (!db.me) {
      return problem(401, 'auth.unauthenticated', 'Necesitas iniciar sesión');
    }
    const url = new URL(request.url);
    const q = url.searchParams.get('q')?.trim().toLowerCase();
    const sort = url.searchParams.get('sort') ?? 'name';
    const limit = Math.min(Math.max(Number(url.searchParams.get('limit') ?? 25), 1), 100);
    const cursor = url.searchParams.get('cursor');
    const offset = cursor ? decodeCursor(cursor, sort) : 0;
    if (offset === null) {
      return problem(400, 'request.invalid_parameter', 'El cursor no es válido');
    }

    const field = sort.replace('-', '') as 'name' | 'createdAt';
    const direction = sort.startsWith('-') ? -1 : 1;
    const filtered = db.companies
      .filter((c) => !q || c.name.toLowerCase().includes(q) || c.taxId.toLowerCase().includes(q))
      .sort((a, b) => a[field].localeCompare(b[field], 'es') * direction);

    const items = filtered.slice(offset, offset + limit);
    const hasNext = offset + limit < filtered.length;
    const page: CompanyPage = {
      items,
      // Como el backend real: en la última página nextCursor no llega (ni siquiera como null).
      pageInfo: hasNext ? { hasNext, nextCursor: encodeCursor(offset + limit, sort) } : { hasNext },
    };
    return HttpResponse.json(page);
  }),

  http.post<never, CompanyCreate>(`${API}/companies`, async ({ request }) => {
    if (!db.me) {
      return problem(401, 'auth.unauthenticated', 'Necesitas iniciar sesión');
    }
    const body = await request.json();
    const name = body.name?.trim() ?? '';
    const taxId = normalizeTaxId(body.taxId ?? '');
    const errors = [
      ...(name ? [] : [{ field: 'name', code: 'required', message: 'El nombre es obligatorio.' }]),
      ...(isValidTaxId(taxId)
        ? []
        : [{ field: 'taxId', code: 'tax_id.invalid', message: 'El NIF no es válido.' }]),
    ];
    if (errors.length) {
      return problem(422, 'validation', 'Datos no válidos', { errors });
    }
    if (db.companies.some((c) => c.taxId === taxId)) {
      return problem(409, 'company.tax_id.duplicate', 'Ya existe una empresa con ese NIF');
    }
    const now = new Date().toISOString();
    const created: Company = {
      ...body,
      id: crypto.randomUUID(),
      name,
      taxId,
      address: body.address ?? { country: 'ES' },
      isCustomer: body.isCustomer ?? true,
      isSupplier: body.isSupplier ?? false,
      createdAt: now,
      updatedAt: now,
    };
    db.companyHistory[created.id] = [
      { id: '1', occurredAt: now, action: 'created', actor: ANA, changes: [] },
    ];
    db.companies.push(created);
    return HttpResponse.json(created, {
      status: 201,
      headers: { Location: `${API}/companies/${created.id}`, ETag: '"0"' },
    });
  }),

  // Antes que /companies/:companyId, o «duplicates» se tomaría por un id.
  http.get(`${API}/companies/duplicates`, ({ request }) => {
    const url = new URL(request.url);
    const name = url.searchParams.get('name')?.trim().toLowerCase() ?? '';
    const taxId = normalizeTaxId(url.searchParams.get('taxId') ?? '');
    const excluded = url.searchParams.get('excludeId');
    const items: CompanyDuplicateList['items'] = db.companies
      .filter((c) => c.id !== excluded)
      .flatMap((c): CompanyDuplicateList['items'] => {
        if (taxId && c.taxId === taxId) {
          return [{ company: c, reason: 'tax_id' }];
        }
        const words = name.split(/\s+/).filter((word) => word.length > 2);
        return words.length && words.every((word) => c.name.toLowerCase().includes(word))
          ? [{ company: c, reason: 'similar_name' }]
          : [];
      })
      .sort((a, b) => (a.reason === b.reason ? 0 : a.reason === 'tax_id' ? -1 : 1))
      .slice(0, 5);
    return HttpResponse.json({ items });
  }),

  http.get(`${API}/companies/:companyId`, ({ params }) => {
    const found = findCompany(params['companyId']);
    return found
      ? HttpResponse.json(found, { headers: { ETag: etag(db.companyVersions, found.id) } })
      : companyNotFound();
  }),

  http.put<{ companyId: string }, CompanyUpdate>(
    `${API}/companies/:companyId`,
    async ({ params, request }) => {
      const found = findCompany(params.companyId);
      if (!found) {
        return companyNotFound();
      }
      if (request.headers.get('If-Match') !== etag(db.companyVersions, found.id)) {
        return stale();
      }
      const body = await request.json();
      const taxId = normalizeTaxId(body.taxId ?? '');
      const errors = [
        ...(body.name?.trim()
          ? []
          : [{ field: 'name', code: 'required', message: 'Este campo es obligatorio.' }]),
        ...(isValidTaxId(taxId)
          ? []
          : [{ field: 'taxId', code: 'tax_id.invalid', message: 'El NIF no es válido.' }]),
        ...(body.isCustomer || body.isSupplier
          ? []
          : [
              {
                field: 'isCustomer',
                code: 'company.kind.required',
                message: 'Tiene que ser cliente, proveedor o las dos cosas.',
              },
            ]),
      ];
      if (errors.length) {
        return problem(422, 'validation', 'Datos no válidos', { errors });
      }
      if (db.companies.some((c) => c.taxId === taxId && c.id !== found.id)) {
        return problem(409, 'company.tax_id.duplicate', 'Ya existe una empresa con ese NIF');
      }
      const updated: Company = {
        ...found,
        ...body,
        name: body.name.trim(),
        taxId,
        updatedAt: new Date().toISOString(),
      };
      db.companies = db.companies.map((c) => (c.id === found.id ? updated : c));
      bump(db.companyVersions, found.id);
      record(found.id, found, updated);
      return HttpResponse.json(updated, { headers: { ETag: etag(db.companyVersions, found.id) } });
    },
  ),

  http.get(`${API}/companies/:companyId/history`, ({ params }) => {
    const found = findCompany(params['companyId']);
    if (!found) {
      return companyNotFound();
    }
    const page: AuditEventPage = {
      items: db.companyHistory[found.id] ?? [],
      pageInfo: { hasNext: false },
    };
    return HttpResponse.json(page);
  }),

  http.get(`${API}/companies/:companyId/contacts`, ({ params }) => {
    const found = findCompany(params['companyId']);
    if (!found) {
      return companyNotFound();
    }
    const items = db.contacts
      .filter((c) => c.companyId === found.id)
      .sort((a, b) => a.firstName.localeCompare(b.firstName, 'es'));
    const list: ContactList = { items };
    return HttpResponse.json(list);
  }),

  http.post<{ companyId: string }, ContactInput>(
    `${API}/companies/:companyId/contacts`,
    async ({ params, request }) => {
      const found = findCompany(params.companyId);
      if (!found) {
        return companyNotFound();
      }
      const body = await request.json();
      const invalid = validateContact(body);
      if (invalid) {
        return invalid;
      }
      const now = new Date().toISOString();
      const created: Contact = {
        ...body,
        firstName: body.firstName.trim(),
        id: crypto.randomUUID(),
        companyId: found.id,
        createdAt: now,
        updatedAt: now,
      };
      db.contacts.push(created);
      return HttpResponse.json(created, {
        status: 201,
        headers: {
          Location: `${API}/companies/${found.id}/contacts/${created.id}`,
          ETag: etag(db.contactVersions, created.id),
        },
      });
    },
  ),

  http.get(`${API}/companies/:companyId/contacts/:contactId`, ({ params }) => {
    const found = findContact(params['companyId'], params['contactId']);
    return found
      ? HttpResponse.json(found, { headers: { ETag: etag(db.contactVersions, found.id) } })
      : problem(404, 'contact.not_found', 'No existe el contacto');
  }),

  http.put<{ companyId: string; contactId: string }, ContactInput>(
    `${API}/companies/:companyId/contacts/:contactId`,
    async ({ params, request }) => {
      const found = findContact(params.companyId, params.contactId);
      if (!found) {
        return problem(404, 'contact.not_found', 'No existe el contacto');
      }
      if (request.headers.get('If-Match') !== etag(db.contactVersions, found.id)) {
        return stale();
      }
      const body = await request.json();
      const invalid = validateContact(body);
      if (invalid) {
        return invalid;
      }
      const updated: Contact = { ...found, ...body, updatedAt: new Date().toISOString() };
      db.contacts = db.contacts.map((c) => (c.id === found.id ? updated : c));
      bump(db.contactVersions, found.id);
      return HttpResponse.json(updated, { headers: { ETag: etag(db.contactVersions, found.id) } });
    },
  ),

  http.delete(`${API}/companies/:companyId/contacts/:contactId`, ({ params }) => {
    const found = findContact(params['companyId'], params['contactId']);
    if (!found) {
      return problem(404, 'contact.not_found', 'No existe el contacto');
    }
    db.contacts = db.contacts.filter((c) => c.id !== found.id);
    return new HttpResponse(null, { status: 204 });
  }),

  // Ajustes de la empresa (paso 1.9): If-Match contra la versión, 412 si no coincide.
  http.get(`${API}/settings/company`, () => settingsResponse()),

  http.put<never, CompanySettingsUpdate>(`${API}/settings/company`, async ({ request }) => {
    const stale = checkIfMatch(request);
    if (stale) {
      return stale;
    }
    const body = await request.json();
    const taxId = body.taxId ? normalizeTaxId(body.taxId) : null;
    const errors = [
      ...(body.legalName?.trim()
        ? []
        : [{ field: 'legalName', code: 'required', message: 'La razón social es obligatoria.' }]),
      ...(taxId && !isValidTaxId(taxId)
        ? [{ field: 'taxId', code: 'tax_id.invalid', message: 'El NIF no es válido.' }]
        : []),
    ];
    if (errors.length) {
      return problem(422, 'validation', 'Datos no válidos', { errors });
    }
    const before = db.settings;
    db.settings = { ...body, legalName: body.legalName.trim(), taxId, logoUrl: before.logoUrl };
    recordSettingsChange(before.legalName, db.settings.legalName);
    return settingsResponse();
  }),

  http.put(`${API}/settings/company/logo`, async ({ request }) => {
    const stale = checkIfMatch(request);
    if (stale) {
      return stale;
    }
    const file = (await request.formData()).get('file');
    // En Vitest el fichero viene de otro entorno (undici frente a jsdom): instanceof Blob falla, se mira su tipo.
    const fileType = typeof file === 'object' && file !== null ? file.type : '';
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(fileType)) {
      return problem(422, 'validation', 'Datos no válidos', {
        errors: [
          { field: 'file', code: 'logo.unsupported_type', message: 'El logo no es una imagen.' },
        ],
      });
    }
    // Una imagen de 1×1 vale para enseñar algo en mock, Storybook y E2E.
    db.settings = {
      ...db.settings,
      logoUrl:
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
    };
    return settingsResponse();
  }),

  http.delete(`${API}/settings/company/logo`, ({ request }) => {
    const stale = checkIfMatch(request);
    if (stale) {
      return stale;
    }
    db.settings = { ...db.settings, logoUrl: undefined };
    return settingsResponse();
  }),

  http.get(`${API}/settings/company/history`, () => {
    const page: AuditEventPage = { items: db.settingsHistory, pageInfo: { hasNext: false } };
    return HttpResponse.json(page);
  }),

  // Cierre de sesión del BFF: 202 con la URL a la que navegar.
  http.post('/logout', () => {
    db.me = null;
    return new HttpResponse(null, { status: 202, headers: { Location: '/' } });
  }),
];

function settingsResponse() {
  return HttpResponse.json(db.settings, { headers: { ETag: `"${db.settingsVersion}"` } });
}

/** 412 si If-Match no es la versión actual; si coincide, la siguiente escritura sube la versión. */
function checkIfMatch(request: Request) {
  if (request.headers.get('If-Match') !== `"${db.settingsVersion}"`) {
    return problem(
      412,
      'concurrency.precondition_failed',
      'Otro usuario ha modificado este registro',
    );
  }
  db.settingsVersion++;
  return null;
}

function recordSettingsChange(from: string, to: string) {
  if (from === to) {
    return;
  }
  db.settingsHistory = [
    {
      id: String(db.settingsHistory.length + 1),
      occurredAt: new Date().toISOString(),
      action: 'updated',
      actor: { id: 'user-ana', name: 'Ana García' },
      changes: [{ field: 'legalName', from, to }],
    },
    ...db.settingsHistory,
  ];
}

function findCompany(id: unknown): Company | undefined {
  return db.companies.find((c) => c.id === id);
}

function findContact(companyId: unknown, contactId: unknown): Contact | undefined {
  return db.contacts.find((c) => c.id === contactId && c.companyId === companyId);
}

function companyNotFound() {
  return problem(404, 'company.not_found', 'La empresa no existe');
}

function stale() {
  return problem(
    412,
    'concurrency.precondition_failed',
    'Otro usuario ha modificado este registro',
  );
}

function etag(versions: Record<string, number>, id: string): string {
  return `"${versions[id] ?? 0}"`;
}

function bump(versions: Record<string, number>, id: string): void {
  versions[id] = (versions[id] ?? 0) + 1;
}

function validateContact(body: ContactInput) {
  const errors = [
    ...(body.firstName?.trim()
      ? []
      : [{ field: 'firstName', code: 'required', message: 'Este campo es obligatorio.' }]),
    ...(body.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(body.email)
      ? [{ field: 'email', code: 'email.invalid', message: 'El correo no es válido.' }]
      : []),
  ];
  return errors.length ? problem(422, 'validation', 'Datos no válidos', { errors }) : null;
}

/** Historial como el del backend: solo los campos que cambian. */
function record(id: string, before: Company, after: Company): void {
  const flat = (c: Company): Record<string, string | null> => ({
    name: c.name,
    taxId: c.taxId,
    tradeName: c.tradeName ?? null,
    email: c.email ?? null,
    phone: c.phone ?? null,
    'address.city': c.address.city ?? null,
    'address.postalCode': c.address.postalCode ?? null,
    creditLimit: c.creditLimit?.amount ?? null,
  });
  const from = flat(before);
  const to = flat(after);
  const changes = Object.keys(to)
    .filter((field) => from[field] !== to[field])
    .map((field) => ({ field, from: from[field], to: to[field] }));
  if (changes.length) {
    const history = db.companyHistory[id] ?? [];
    db.companyHistory[id] = [
      {
        id: String(history.length + 1),
        occurredAt: new Date().toISOString(),
        action: 'updated',
        actor: ANA,
        changes,
      },
      ...history,
    ];
  }
}
