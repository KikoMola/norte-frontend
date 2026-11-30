import { HttpResponse, http } from 'msw';

import type {
  PaymentMethod,
  PaymentMethodInput,
  Problem,
  TaxType,
  TaxTypeInput,
  ValidationError,
} from '../../app/api';
import { db } from './db';
import { currentRate } from './settings-seed';

/**
 * Tipos impositivos y formas de pago (paso 1.12) para el modo mock, Vitest, Storybook y E2E. Imitan las reglas del
 * backend que ve la interfaz: validación por campo, nombres únicos, uno por defecto e If-Match.
 */
const API = '/api/v1/settings';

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

const etag = (versions: Record<string, number>, id: string) => `"${versions[id] ?? 0}"`;
const isRate = (value: string | null | undefined) =>
  !!value && /^\d{1,3}(\.\d{1,4})?$/.test(value) && Number(value) <= 100;

/** Primero IVA y luego retenciones; dentro de cada clase, por nombre (como el backend). */
function sortedTaxTypes(): TaxType[] {
  return [...db.taxTypes].sort(
    (a, b) =>
      Number(a.kind !== 'vat') - Number(b.kind !== 'vat') ||
      a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }),
  );
}

function validateTaxType(
  body: TaxTypeInput,
  id: string | null,
  existing?: TaxType,
): ValidationError[] {
  const errors: ValidationError[] = [];
  if (existing && existing.kind !== body.kind) {
    errors.push({ field: 'kind', code: 'tax_type.kind.immutable' });
  }
  const name = body.name?.trim();
  if (!name) {
    errors.push({ field: 'name', code: 'required' });
  } else if (db.taxTypes.some((t) => t.id !== id && t.name.toLowerCase() === name.toLowerCase())) {
    errors.push({ field: 'name', code: 'tax_type.name.duplicate' });
  }
  const dates = new Set<string>();
  body.rates.forEach((rate, i) => {
    if (!rate.validFrom) {
      errors.push({ field: `rates[${i}].validFrom`, code: 'required' });
    } else if (dates.has(rate.validFrom)) {
      errors.push({ field: `rates[${i}].validFrom`, code: 'tax_rate.valid_from.duplicate' });
    } else {
      dates.add(rate.validFrom);
    }
    if (!isRate(rate.rate)) {
      errors.push({ field: `rates[${i}].rate`, code: rate.rate ? 'rate.invalid' : 'required' });
    }
    if (rate.equivalenceSurcharge) {
      if (body.kind === 'withholding') {
        errors.push({
          field: `rates[${i}].equivalenceSurcharge`,
          code: 'tax_rate.surcharge.not_vat',
        });
      } else if (!isRate(rate.equivalenceSurcharge)) {
        errors.push({ field: `rates[${i}].equivalenceSurcharge`, code: 'rate.invalid' });
      }
    }
  });
  return errors;
}

function saveTaxType(id: string, body: TaxTypeInput, createdAt: string): TaxType {
  const rates = body.rates
    .map((rate) => ({ ...rate, equivalenceSurcharge: rate.equivalenceSurcharge || null }))
    .sort((a, b) => b.validFrom.localeCompare(a.validFrom));
  const saved: TaxType = {
    kind: body.kind,
    name: body.name.trim(),
    isDefault: !!body.isDefault,
    rates,
    id,
    currentRate: currentRate(rates),
    createdAt,
    updatedAt: new Date().toISOString(),
  };
  db.taxTypes = [
    ...db.taxTypes
      .filter((t) => t.id !== id)
      .map((t) => (saved.isDefault && t.kind === saved.kind ? { ...t, isDefault: false } : t)),
    saved,
  ];
  return saved;
}

function validatePaymentMethod(body: PaymentMethodInput, id: string | null): ValidationError[] {
  const errors: ValidationError[] = [];
  const name = body.name?.trim();
  if (!name) {
    errors.push({ field: 'name', code: 'required' });
  } else if (
    db.paymentMethods.some((m) => m.id !== id && m.name.toLowerCase() === name.toLowerCase())
  ) {
    errors.push({ field: 'name', code: 'payment_method.name.duplicate' });
  }
  let previous = -1;
  let total = 0;
  body.installments.forEach((installment, i) => {
    if (!Number.isInteger(installment.days) || installment.days < 0 || installment.days > 365) {
      errors.push({ field: `installments[${i}].days`, code: 'installment.days.invalid' });
    } else if (installment.days <= previous) {
      errors.push({ field: `installments[${i}].days`, code: 'installment.days.order' });
    } else {
      previous = installment.days;
    }
    const percentage = Number(installment.percentage);
    if (
      !/^\d{1,3}(\.\d{1,2})?$/.test(installment.percentage) ||
      percentage <= 0 ||
      percentage > 100
    ) {
      errors.push({
        field: `installments[${i}].percentage`,
        code: 'installment.percentage.invalid',
      });
    } else {
      total += Math.round(percentage * 100);
    }
  });
  if (!errors.length && total !== 10000) {
    errors.push({ field: 'installments', code: 'payment_method.installments.total' });
  }
  return errors;
}

function savePaymentMethod(id: string, body: PaymentMethodInput, createdAt: string): PaymentMethod {
  const saved: PaymentMethod = {
    name: body.name.trim(),
    means: body.means,
    isDefault: !!body.isDefault,
    installments: body.installments,
    id,
    createdAt,
    updatedAt: new Date().toISOString(),
  };
  db.paymentMethods = [
    ...db.paymentMethods
      .filter((m) => m.id !== id)
      .map((m) => (saved.isDefault ? { ...m, isDefault: false } : m)),
    saved,
  ].sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }));
  return saved;
}

export const settingsHandlers = [
  http.get(`${API}/tax-types`, () => HttpResponse.json({ items: sortedTaxTypes() })),

  http.post<never, TaxTypeInput>(`${API}/tax-types`, async ({ request }) => {
    const body = await request.json();
    const errors = validateTaxType(body, null);
    if (errors.length) {
      return problem(422, 'validation', 'Datos no válidos', errors);
    }
    const saved = saveTaxType(crypto.randomUUID(), body, new Date().toISOString());
    return HttpResponse.json(saved, {
      status: 201,
      headers: { ETag: '"0"', Location: `${API}/tax-types/${saved.id}` },
    });
  }),

  http.get(`${API}/tax-types/:id`, ({ params }) => {
    const found = db.taxTypes.find((t) => t.id === params['id']);
    return found
      ? HttpResponse.json(found, { headers: { ETag: etag(db.taxTypeVersions, found.id) } })
      : problem(404, 'tax_type.not_found', 'No existe el tipo impositivo');
  }),

  http.put<{ id: string }, TaxTypeInput>(`${API}/tax-types/:id`, async ({ params, request }) => {
    const found = db.taxTypes.find((t) => t.id === params.id);
    if (!found) {
      return problem(404, 'tax_type.not_found', 'No existe el tipo impositivo');
    }
    if (request.headers.get('If-Match') !== etag(db.taxTypeVersions, found.id)) {
      return problem(
        412,
        'concurrency.precondition_failed',
        'Otro usuario ha modificado este registro',
      );
    }
    const body = await request.json();
    const errors = validateTaxType(body, found.id, found);
    if (errors.length) {
      return problem(422, 'validation', 'Datos no válidos', errors);
    }
    const saved = saveTaxType(found.id, body, found.createdAt);
    db.taxTypeVersions[found.id] = (db.taxTypeVersions[found.id] ?? 0) + 1;
    return HttpResponse.json(saved, { headers: { ETag: etag(db.taxTypeVersions, found.id) } });
  }),

  http.get(`${API}/payment-methods`, () => HttpResponse.json({ items: db.paymentMethods })),

  http.post<never, PaymentMethodInput>(`${API}/payment-methods`, async ({ request }) => {
    const body = await request.json();
    const errors = validatePaymentMethod(body, null);
    if (errors.length) {
      return problem(422, 'validation', 'Datos no válidos', errors);
    }
    const saved = savePaymentMethod(crypto.randomUUID(), body, new Date().toISOString());
    return HttpResponse.json(saved, {
      status: 201,
      headers: { ETag: '"0"', Location: `${API}/payment-methods/${saved.id}` },
    });
  }),

  http.get(`${API}/payment-methods/:id`, ({ params }) => {
    const found = db.paymentMethods.find((m) => m.id === params['id']);
    return found
      ? HttpResponse.json(found, { headers: { ETag: etag(db.paymentMethodVersions, found.id) } })
      : problem(404, 'payment_method.not_found', 'No existe la forma de pago');
  }),

  http.put<{ id: string }, PaymentMethodInput>(
    `${API}/payment-methods/:id`,
    async ({ params, request }) => {
      const found = db.paymentMethods.find((m) => m.id === params.id);
      if (!found) {
        return problem(404, 'payment_method.not_found', 'No existe la forma de pago');
      }
      if (request.headers.get('If-Match') !== etag(db.paymentMethodVersions, found.id)) {
        return problem(
          412,
          'concurrency.precondition_failed',
          'Otro usuario ha modificado este registro',
        );
      }
      const body = await request.json();
      const errors = validatePaymentMethod(body, found.id);
      if (errors.length) {
        return problem(422, 'validation', 'Datos no válidos', errors);
      }
      const saved = savePaymentMethod(found.id, body, found.createdAt);
      db.paymentMethodVersions[found.id] = (db.paymentMethodVersions[found.id] ?? 0) + 1;
      return HttpResponse.json(saved, {
        headers: { ETag: etag(db.paymentMethodVersions, found.id) },
      });
    },
  ),
];
