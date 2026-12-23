import { HttpResponse, http } from 'msw';

import type {
  Invoice,
  InvoiceDraftInput,
  InvoicePaymentInput,
  InvoiceSummary,
  DocumentTaxLine,
  Problem,
  ValidationError,
} from '../../app/api';
import { db } from './db';

/**
 * Facturación simulada (pasos 1.13 a 1.21) para el modo mock, Vitest, Storybook y E2E. Imita lo que ve la interfaz:
 * totales con el redondeo del ADR 0010 (céntimos con enteros, sin coma flotante), número al emitir por serie y año,
 * inmutabilidad, cobros, envío y cifras del inicio.
 */
const API = '/api/v1/invoices';
const SERIES = { id: '9f000000-0000-4000-8000-000000000001', code: 'F' };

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

/** Importe en diezmilésimas (4 decimales) como entero, para multiplicar sin errores de coma flotante. */
const toUnits = (value: string, decimals: number) => {
  const [int, frac = ''] = value.replace('-', '').split('.');
  const units =
    BigInt(int) * 10n ** BigInt(decimals) +
    BigInt((frac + '0'.repeat(decimals)).slice(0, decimals));
  return value.startsWith('-') ? -units : units;
};
/** Redondea a céntimos, mitad hacia arriba (lejos de cero), una sola vez. */
const roundTo = (value: bigint, fromDecimals: number) => {
  const divisor = 10n ** BigInt(fromDecimals - 2);
  const half = divisor / 2n;
  const sign = value < 0n ? -1n : 1n;
  return sign * ((sign * value + half) / divisor);
};
const cents = (value: bigint) => {
  const sign = value < 0n ? '-' : '';
  const abs = value < 0n ? -value : value;
  return `${sign}${abs / 100n}.${String(abs % 100n).padStart(2, '0')}`;
};
const money = (value: bigint) => ({ amount: cents(value), currency: 'EUR' });

function rateOn(taxTypeId: string | null | undefined, date: string) {
  const type = db.taxTypes.find((candidate) => candidate.id === taxTypeId);
  return type?.rates.find((rate) => rate.validFrom <= date) ?? null;
}

/** Calcula líneas, desglose y totales con los porcentajes vigentes en la fecha (ADR 0010). */
export function price(input: InvoiceDraftInput) {
  const groups = new Map<string, { vat: string; surcharge: string; base: bigint }>();
  const lines = input.lines.map((line) => {
    const rate = rateOn(line.taxTypeId, input.issueDate);
    const vat = rate?.rate ?? '0';
    const surcharge = input.equivalenceSurcharge ? (rate?.equivalenceSurcharge ?? '0') : '0';
    // cantidad (4) × precio (4) × (100 − descuento) (4+2) → 4+4+6 decimales
    const factor = toUnits('100', 4) - toUnits(line.discount ?? '0', 4);
    const exact = toUnits(line.quantity, 4) * toUnits(line.unitPrice.amount, 4) * factor;
    const base = roundTo(exact, 14);
    const key = `${vat}|${surcharge}`;
    const group = groups.get(key) ?? { vat, surcharge, base: 0n };
    group.base += base;
    groups.set(key, group);
    return {
      ...line,
      discount: line.discount || null,
      productId: line.productId ?? null,
      vatRate: vat,
      surchargeRate: rate?.equivalenceSurcharge && input.equivalenceSurcharge ? surcharge : '0',
      base: money(base),
    };
  });
  const taxes: DocumentTaxLine[] = [];
  let base = 0n;
  let vat = 0n;
  let surcharge = 0n;
  for (const group of groups.values()) {
    const amount = roundTo(group.base * toUnits(group.vat, 4), 8);
    taxes.push({ kind: 'vat', rate: group.vat, base: money(group.base), amount: money(amount) });
    base += group.base;
    vat += amount;
  }
  if (input.equivalenceSurcharge) {
    for (const group of groups.values()) {
      if (group.surcharge !== '0') {
        const amount = roundTo(group.base * toUnits(group.surcharge, 4), 8);
        taxes.push({
          kind: 'surcharge',
          rate: group.surcharge,
          base: money(group.base),
          amount: money(amount),
        });
        surcharge += amount;
      }
    }
  }
  let withholding = 0n;
  const withholdingRate = rateOn(input.withholdingTaxTypeId, input.issueDate);
  if (withholdingRate) {
    withholding = roundTo(base * toUnits(withholdingRate.rate, 4), 8);
    taxes.push({
      kind: 'withholding',
      rate: withholdingRate.rate,
      base: money(base),
      amount: money(withholding),
    });
  }
  return {
    lines,
    taxes,
    base,
    vat,
    surcharge,
    withholding,
    total: base + vat + surcharge - withholding,
  };
}

function validate(input: InvoiceDraftInput): ValidationError[] {
  const errors: ValidationError[] = [];
  const customer = db.companies.find((company) => company.id === input.customerId);
  if (!customer || !customer.isCustomer) {
    errors.push({
      field: 'customerId',
      code: input.customerId ? 'invoice.customer.invalid' : 'required',
    });
  }
  if (!input.issueDate || !/^\d{4}-\d{2}-\d{2}$/.test(input.issueDate)) {
    errors.push({ field: 'issueDate', code: 'required' });
  }
  input.lines.forEach((line, i) => {
    if (!line.description?.trim()) {
      errors.push({ field: `lines[${i}].description`, code: 'required' });
    }
    if (!/^-?\d+(\.\d{1,4})?$/.test(line.quantity) || Number(line.quantity) === 0) {
      errors.push({ field: `lines[${i}].quantity`, code: 'invoice.line.quantity.invalid' });
    }
    if (!/^\d+(\.\d{1,4})?$/.test(line.unitPrice?.amount ?? '')) {
      errors.push({ field: `lines[${i}].unitPrice`, code: 'amount.invalid' });
    }
    if (!db.taxTypes.some((type) => type.id === line.taxTypeId && type.kind === 'vat')) {
      errors.push({ field: `lines[${i}].taxTypeId`, code: 'product.tax_type.invalid' });
    } else if (input.issueDate && !rateOn(line.taxTypeId, input.issueDate)) {
      errors.push({ field: `lines[${i}].taxTypeId`, code: 'invoice.tax_rate.missing' });
    }
  });
  return errors;
}

function customerOf(id: string): Invoice['customer'] {
  const company = db.companies.find((candidate) => candidate.id === id)!;
  return {
    id,
    name: company.name,
    taxId: company.taxId,
    email: company.email ?? null,
    address: company.address,
  };
}

const etag = (invoice: Invoice) => `"${db.invoiceVersions[invoice.id] ?? 0}"`;
const bump = (invoice: Invoice) =>
  (db.invoiceVersions[invoice.id] = (db.invoiceVersions[invoice.id] ?? 0) + 1);
const today = () => new Date().toISOString().slice(0, 10);

function event(kind: Invoice['events'][number]['kind'], detail: string | null = null) {
  return {
    kind,
    occurredAt: new Date().toISOString(),
    actor: { id: 'user-ana', name: 'Ana García' },
    detail,
  };
}

function draftFrom(id: string, input: InvoiceDraftInput, previous?: Invoice): Invoice {
  const priced = price(input);
  return {
    id,
    status: 'draft',
    series: SERIES,
    number: null,
    issueDate: input.issueDate,
    customer: customerOf(input.customerId),
    paymentMethodId: input.paymentMethodId ?? null,
    paymentMethodName: null,
    withholdingTaxTypeId: input.withholdingTaxTypeId ?? null,
    equivalenceSurcharge: !!input.equivalenceSurcharge,
    notes: input.notes ?? null,
    lines: priced.lines,
    taxes: priced.taxes,
    totals: {
      base: money(priced.base),
      vat: money(priced.vat),
      surcharge: money(priced.surcharge),
      withholding: money(priced.withholding),
      total: money(priced.total),
      paid: money(0n),
      outstanding: money(priced.total),
    },
    paymentStatus: 'unpaid',
    overdue: false,
    dueDates: [],
    payments: [],
    events: previous ? [...previous.events, event('updated')] : [event('created')],
    hash: null,
    issuedAt: null,
    sentAt: null,
    createdAt: previous?.createdAt ?? new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

/** Pagos aplicados en orden a los vencimientos: el primero sin cubrir decide si está vencida. */
function withPaymentState(invoice: Invoice): Invoice {
  if (invoice.status !== 'issued') {
    return invoice;
  }
  const paid = invoice.payments.reduce(
    (sum, payment) => sum + toUnits(payment.amount.amount, 2),
    0n,
  );
  const total = toUnits(invoice.totals.total.amount, 2);
  let covered = 0n;
  const pending = invoice.dueDates.find((due) => (covered += toUnits(due.amount.amount, 2)) > paid);
  return {
    ...invoice,
    totals: { ...invoice.totals, paid: money(paid), outstanding: money(total - paid) },
    paymentStatus: paid >= total ? 'paid' : paid > 0n ? 'partial' : 'unpaid',
    overdue: paid < total && !!pending && pending.date < today(),
  };
}

function summaryOf(invoice: Invoice): InvoiceSummary {
  const pending = invoice.status === 'issued' && invoice.paymentStatus !== 'paid';
  return {
    id: invoice.id,
    status: invoice.status,
    number: invoice.number,
    issueDate: invoice.issueDate,
    customer: { id: invoice.customer.id, name: invoice.customer.name },
    total: invoice.totals.total,
    outstanding: invoice.totals.outstanding,
    paymentStatus: invoice.paymentStatus,
    overdue: invoice.overdue,
    nextDueDate: pending ? (invoice.dueDates[0]?.date ?? null) : null,
  };
}

function find(id: unknown) {
  const invoice = db.invoices.find((candidate) => candidate.id === id);
  return invoice ? withPaymentState(invoice) : undefined;
}

function save(invoice: Invoice) {
  db.invoices = [...db.invoices.filter((candidate) => candidate.id !== invoice.id), invoice];
  return withPaymentState(invoice);
}

/** Un borrador nuevo; también lo usan los pedidos de venta al facturarse. */
export function createDraft(input: InvoiceDraftInput): Invoice {
  const invoice = save(draftFrom(crypto.randomUUID(), input));
  db.invoiceVersions[invoice.id] = 0;
  return invoice;
}

const notFound = () => problem(404, 'invoice.not_found', 'No existe la factura');
const notDraft = () =>
  problem(409, 'invoice.not_draft', 'La factura ya está emitida y no se puede cambiar');
const notIssued = () => problem(409, 'invoice.not_issued', 'La factura todavía es un borrador');
const stale = () =>
  problem(412, 'concurrency.precondition_failed', 'Otro usuario ha modificado este registro');

export const invoiceHandlers = [
  http.get(`${API}/summary`, () => {
    const now = new Date();
    const months = Array.from({ length: 6 }, (_, i) => {
      const date = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1);
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    });
    const issued = db.invoices
      .map(withPaymentState)
      .filter((invoice) => invoice.status === 'issued');
    const sum = (list: Invoice[], pick: (invoice: Invoice) => string) =>
      list.reduce((total, invoice) => total + toUnits(pick(invoice), 2), 0n);
    const current = months[5];
    const thisMonth = issued.filter((invoice) => invoice.issueDate.startsWith(current));
    const overdue = issued.filter((invoice) => invoice.overdue);
    return HttpResponse.json({
      month: current,
      invoicedThisMonth: money(sum(thisMonth, (invoice) => invoice.totals.total.amount)),
      invoicesThisMonth: thisMonth.length,
      outstanding: money(sum(issued, (invoice) => invoice.totals.outstanding.amount)),
      overdue: money(sum(overdue, (invoice) => invoice.totals.outstanding.amount)),
      overdueCount: overdue.length,
      monthly: months.map((month) => ({
        month,
        invoiced: money(
          sum(
            issued.filter((invoice) => invoice.issueDate.startsWith(month)),
            (invoice) => invoice.totals.total.amount,
          ),
        ),
      })),
    });
  }),

  http.get(API, ({ request }) => {
    const url = new URL(request.url);
    const status = url.searchParams.get('status') ?? 'all';
    const q = (url.searchParams.get('q') ?? '').toLowerCase();
    const limit = Number(url.searchParams.get('limit') ?? 25);
    const offset = url.searchParams.get('cursor')
      ? Number(atob(url.searchParams.get('cursor')!))
      : 0;
    const matching = db.invoices
      .map(withPaymentState)
      .filter((invoice) => status === 'all' || invoice.status === status)
      .filter(
        (invoice) =>
          !q ||
          (invoice.number ?? '').toLowerCase().includes(q) ||
          invoice.customer.name.toLowerCase().includes(q),
      )
      .sort(
        (a, b) => b.issueDate.localeCompare(a.issueDate) || b.createdAt.localeCompare(a.createdAt),
      );
    const items = matching.slice(offset, offset + limit).map(summaryOf);
    const hasNext = offset + limit < matching.length;
    return HttpResponse.json({
      items,
      pageInfo: { hasNext, nextCursor: hasNext ? btoa(String(offset + limit)) : null },
    });
  }),

  http.post<never, InvoiceDraftInput>(API, async ({ request }) => {
    const body = await request.json();
    const errors = validate(body);
    if (errors.length) {
      return problem(422, 'validation', 'Datos no válidos', errors);
    }
    const invoice = createDraft(body);
    return HttpResponse.json(invoice, {
      status: 201,
      headers: { ETag: etag(invoice), Location: `${API}/${invoice.id}` },
    });
  }),

  http.get(`${API}/:id`, ({ params }) => {
    const invoice = find(params['id']);
    return invoice ? HttpResponse.json(invoice, { headers: { ETag: etag(invoice) } }) : notFound();
  }),

  http.put<{ id: string }, InvoiceDraftInput>(`${API}/:id`, async ({ params, request }) => {
    const invoice = find(params.id);
    if (!invoice) {
      return notFound();
    }
    if (invoice.status !== 'draft') {
      return notDraft();
    }
    if (request.headers.get('If-Match') !== etag(invoice)) {
      return stale();
    }
    const body = await request.json();
    const errors = validate(body);
    if (errors.length) {
      return problem(422, 'validation', 'Datos no válidos', errors);
    }
    const saved = save(draftFrom(invoice.id, body, invoice));
    bump(saved);
    return HttpResponse.json(saved, { headers: { ETag: etag(saved) } });
  }),

  http.delete(`${API}/:id`, ({ params }) => {
    const invoice = find(params['id']);
    if (!invoice) {
      return notFound();
    }
    if (invoice.status !== 'draft') {
      return notDraft();
    }
    db.invoices = db.invoices.filter((candidate) => candidate.id !== invoice.id);
    return new HttpResponse(null, { status: 204 });
  }),

  http.post(`${API}/:id/issue`, ({ params, request }) => {
    const invoice = find(params['id']);
    if (!invoice) {
      return notFound();
    }
    if (invoice.status !== 'draft') {
      return notDraft();
    }
    if (request.headers.get('If-Match') !== etag(invoice)) {
      return stale();
    }
    if (!invoice.lines.length) {
      return problem(422, 'validation', 'Datos no válidos', [
        { field: 'lines', code: 'invoice.lines.empty' },
      ]);
    }
    const year = invoice.issueDate.slice(0, 4);
    const key = `${SERIES.code}${year}`;
    db.invoiceCounters[key] = (db.invoiceCounters[key] ?? 0) + 1;
    const company = db.companies.find((candidate) => candidate.id === invoice.customer.id);
    const method =
      db.paymentMethods.find((candidate) => candidate.id === invoice.paymentMethodId) ??
      db.paymentMethods.find((candidate) => candidate.id === company?.paymentMethodId) ??
      db.paymentMethods.find((candidate) => candidate.isDefault)!;
    const total = toUnits(invoice.totals.total.amount, 2);
    let assigned = 0n;
    const dueDates = method.installments.map((installment, i, all) => {
      const date = new Date(`${invoice.issueDate}T00:00:00Z`);
      date.setUTCDate(date.getUTCDate() + installment.days);
      const amount =
        i === all.length - 1
          ? total - assigned
          : roundTo(total * toUnits(installment.percentage, 2), 6);
      assigned += amount;
      return { date: date.toISOString().slice(0, 10), amount: money(amount) };
    });
    const issued = save({
      ...invoice,
      status: 'issued',
      number: `${key}-${String(db.invoiceCounters[key]).padStart(5, '0')}`,
      paymentMethodId: method.id,
      paymentMethodName: method.name,
      dueDates,
      hash: crypto.randomUUID().replace(/-/g, '').repeat(2),
      issuedAt: new Date().toISOString(),
      events: [
        ...invoice.events,
        event('issued', `${key}-${String(db.invoiceCounters[key]).padStart(5, '0')}`),
      ],
    });
    bump(issued);
    return HttpResponse.json(issued, { headers: { ETag: etag(issued) } });
  }),

  http.get(`${API}/:id/pdf`, ({ params }) => {
    const invoice = find(params['id']);
    if (!invoice) {
      return notFound();
    }
    if (invoice.status !== 'issued') {
      return notIssued();
    }
    return HttpResponse.json({
      url: `${location.origin}/mock-files/${invoice.number}.pdf`,
      expiresAt: new Date(Date.now() + 5 * 60_000).toISOString(),
    });
  }),

  http.post<{ id: string }, { to?: string | null; message?: string | null }>(
    `${API}/:id/send`,
    async ({ params, request }) => {
      const invoice = find(params.id);
      if (!invoice) {
        return notFound();
      }
      if (invoice.status !== 'issued') {
        return notIssued();
      }
      const body = await request.json();
      const to = body.to?.trim() || invoice.customer.email;
      if (!to) {
        return problem(422, 'validation', 'Datos no válidos', [
          { field: 'to', code: 'invoice.email.missing' },
        ]);
      }
      const sent = save({
        ...invoice,
        sentAt: new Date().toISOString(),
        events: [...invoice.events, event('sent', to)],
      });
      bump(sent);
      db.sentMails = [...db.sentMails, { to, number: invoice.number! }];
      return HttpResponse.json(sent, { headers: { ETag: etag(sent) } });
    },
  ),

  http.post<{ id: string }, InvoicePaymentInput>(
    `${API}/:id/payments`,
    async ({ params, request }) => {
      const invoice = find(params.id);
      if (!invoice) {
        return notFound();
      }
      if (invoice.status !== 'issued') {
        return notIssued();
      }
      const body = await request.json();
      const amount = /^\d+(\.\d{1,2})?$/.test(body.amount?.amount ?? '')
        ? toUnits(body.amount.amount, 2)
        : 0n;
      const errors: ValidationError[] = [];
      if (!body.paidOn) {
        errors.push({ field: 'paidOn', code: 'required' });
      }
      if (amount <= 0n) {
        errors.push({ field: 'amount', code: 'payment.amount.invalid' });
      } else if (amount > toUnits(invoice.totals.outstanding.amount, 2)) {
        errors.push({ field: 'amount', code: 'payment.amount.exceeds' });
      }
      if (errors.length) {
        return problem(422, 'validation', 'Datos no válidos', errors);
      }
      const collected = save({
        ...invoice,
        payments: [
          ...invoice.payments,
          {
            id: crypto.randomUUID(),
            paidOn: body.paidOn,
            amount: money(amount),
            paymentMethodId: body.paymentMethodId ?? null,
            note: body.note ?? null,
          },
        ],
        events: [...invoice.events, event('payment', cents(amount))],
      });
      bump(collected);
      return HttpResponse.json(collected, { status: 201, headers: { ETag: etag(collected) } });
    },
  ),

  http.delete(`${API}/:id/payments/:paymentId`, ({ params }) => {
    const invoice = find(params['id']);
    const payment = invoice?.payments.find((candidate) => candidate.id === params['paymentId']);
    if (!invoice || !payment) {
      return problem(404, 'payment.not_found', 'No existe el cobro');
    }
    const updated = save({
      ...invoice,
      payments: invoice.payments.filter((candidate) => candidate.id !== payment.id),
      events: [...invoice.events, event('payment_removed', payment.amount.amount)],
    });
    bump(updated);
    return HttpResponse.json(updated, { headers: { ETag: etag(updated) } });
  }),

  http.get('/api/v1/settings/invoice-series', () =>
    HttpResponse.json({
      items: [
        { ...SERIES, name: 'Facturas', isRectifying: false, isDefault: true },
        {
          id: '9f000000-0000-4000-8000-000000000002',
          code: 'R',
          name: 'Rectificativas',
          isRectifying: true,
          isDefault: true,
        },
      ],
    }),
  ),
];
