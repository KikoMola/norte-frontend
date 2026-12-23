import { HttpResponse, http } from 'msw';

import type {
  DeliveryInput,
  PriceList,
  PriceListInput,
  ProductFamilyListInput,
  QuoteInput,
  QuoteSendInput,
  SalesOrder,
  SalesOrderInput,
  ValidationError,
} from '../../app/api';
import { db } from './db';
import { createDraft } from './invoices-mock';
import { eur, invalid, matches, now, page, param, pdf, problem, put, stale } from './mock-http';
import {
  deliver,
  nextNumber,
  orderFrom,
  partyOf,
  pendingInvoice,
  quoteFrom,
  settleOrder,
  trade,
  voidMoves,
} from './trade-db';

const API = '/api/v1';
const byNumber = (a: { number: string }, b: { number: string }) => b.number.localeCompare(a.number);

export function lineErrors(lines: QuoteInput['lines']): ValidationError[] {
  if (!lines.length) {
    return [{ field: 'lines', code: 'invoice.lines.empty' }];
  }
  return lines.flatMap((line, i) =>
    Number(line.quantity) === 0
      ? [{ field: `lines[${i}].quantity`, code: 'invoice.line.quantity.invalid' }]
      : [],
  );
}

const quoteErrors = (body: QuoteInput) => [
  ...lineErrors(body.lines),
  ...(body.validUntil < body.issueDate
    ? [{ field: 'validUntil', code: 'quote.valid_until.before_date' }]
    : []),
];
const closed = () => problem(409, 'quote.closed', 'El presupuesto ya está cerrado');
const isOpen = (status: string) => status === 'draft' || status === 'sent';

export const salesHandlers = [
  http.get(`${API}/quotes`, ({ request }) => {
    const status = param(request, 'status') ?? 'open';
    return page(
      request,
      trade()
        .quotes.filter(
          (quote) =>
            status === 'all' ||
            (status === 'open' ? isOpen(quote.status) : quote.status === status),
        )
        .filter((quote) => matches(request, quote.number, quote.customer.name))
        .sort(byNumber)
        .map((quote) => ({ ...quote, total: quote.totals.total })),
    );
  }),
  http.post<never, QuoteInput>(`${API}/quotes`, async ({ request }) => {
    const state = trade();
    const body = await request.json();
    const errors = quoteErrors(body);
    if (errors.length) {
      return invalid(...errors);
    }
    const quote = quoteFrom(
      {
        id: crypto.randomUUID(),
        number: nextNumber(state, 'P'),
        status: 'draft',
        createdAt: now(),
      },
      body,
    );
    return state.versions.respond(put(state.quotes, quote), 201);
  }),
  http.get(`${API}/quotes/:id`, ({ params }) => {
    const quote = trade().quotes.find(({ id }) => id === params['id']);
    return quote
      ? trade().versions.respond(quote)
      : problem(404, 'quote.not_found', 'No existe el presupuesto');
  }),
  http.put<{ id: string }, QuoteInput>(`${API}/quotes/:id`, async ({ params, request }) => {
    const state = trade();
    const quote = state.quotes.find(({ id }) => id === params.id)!;
    if (!isOpen(quote.status)) {
      return closed();
    }
    if (state.versions.isStale(request, quote.id)) {
      return stale();
    }
    const body = await request.json();
    const errors = quoteErrors(body);
    if (errors.length) {
      return invalid(...errors);
    }
    state.versions.bump(quote.id);
    return state.versions.respond(put(state.quotes, quoteFrom(quote, body)));
  }),
  http.delete(`${API}/quotes/:id`, ({ params }) => {
    const state = trade();
    state.quotes = state.quotes.filter(({ id }) => id !== params['id']);
    return new HttpResponse(null, { status: 204 });
  }),
  http.get(`${API}/quotes/:id/pdf`, ({ params }) =>
    pdf(`${trade().quotes.find(({ id }) => id === params['id'])!.number}.pdf`),
  ),
  http.post<{ id: string }, QuoteSendInput>(
    `${API}/quotes/:id/send`,
    async ({ params, request }) => {
      const state = trade();
      const quote = state.quotes.find(({ id }) => id === params.id)!;
      const { byEmail, to } = await request.json();
      state.versions.bump(quote.id);
      return state.versions.respond(
        put(state.quotes, {
          ...quote,
          status: 'sent',
          sentAt: now(),
          sentTo: byEmail === false ? null : (to ?? null),
        }),
      );
    },
  ),
  http.post(`${API}/quotes/:id/accept`, ({ params, request }) => {
    const state = trade();
    const quote = state.quotes.find(({ id }) => id === params['id'])!;
    if (!isOpen(quote.status)) {
      return closed();
    }
    if (state.versions.isStale(request, quote.id)) {
      return stale();
    }
    const order = orderFrom(
      {
        id: crypto.randomUUID(),
        number: nextNumber(state, 'PV'),
        createdAt: now(),
        quote: { id: quote.id, number: quote.number },
      },
      { ...quote, customerId: quote.customer.id, orderDate: now().slice(0, 10) },
    );
    state.orders.push(order);
    state.versions.bump(quote.id);
    return state.versions.respond(
      put(state.quotes, {
        ...quote,
        status: 'accepted',
        expired: false,
        closedAt: now(),
        salesOrder: { id: order.id, number: order.number },
      }),
    );
  }),
  http.post<{ id: string }, { reason?: string | null }>(
    `${API}/quotes/:id/reject`,
    async ({ params, request }) => {
      const state = trade();
      const quote = state.quotes.find(({ id }) => id === params.id)!;
      const { reason } = await request.json();
      state.versions.bump(quote.id);
      return state.versions.respond(
        put(state.quotes, {
          ...quote,
          status: 'rejected',
          expired: false,
          closedAt: now(),
          rejectionReason: reason ?? null,
        }),
      );
    },
  ),

  http.get(`${API}/sales-orders`, ({ request }) => {
    const status = param(request, 'status') ?? 'open';
    const included = (order: SalesOrder) =>
      ({
        all: true,
        open: order.status === 'confirmed',
        to_deliver:
          order.status === 'confirmed' && ['pending', 'partial'].includes(order.deliveryStatus),
        to_invoice: order.invoiceable,
        completed: order.status === 'completed',
        cancelled: order.status === 'cancelled',
      })[status];
    return page(
      request,
      trade()
        .orders.filter(included)
        .filter((order) => matches(request, order.number, order.customer.name))
        .sort(byNumber)
        .map((order) => ({ ...order, total: order.totals.total })),
    );
  }),
  http.post<never, SalesOrderInput>(`${API}/sales-orders`, async ({ request }) => {
    const state = trade();
    const body = await request.json();
    const errors = lineErrors(body.lines);
    if (errors.length) {
      return invalid(...errors);
    }
    const order = orderFrom(
      { id: crypto.randomUUID(), number: nextNumber(state, 'PV'), createdAt: now() },
      body,
    );
    return state.versions.respond(put(state.orders, order), 201);
  }),
  http.get(`${API}/sales-orders/:id`, ({ params }) => {
    const order = trade().orders.find(({ id }) => id === params['id']);
    return order
      ? trade().versions.respond(order)
      : problem(404, 'sales_order.not_found', 'No existe el pedido');
  }),
  http.put<{ id: string }, SalesOrderInput>(
    `${API}/sales-orders/:id`,
    async ({ params, request }) => {
      const state = trade();
      const order = state.orders.find(({ id }) => id === params.id)!;
      if (state.versions.isStale(request, order.id)) {
        return stale();
      }
      const body = await request.json();
      const errors = lineErrors(body.lines);
      if (errors.length) {
        return invalid(...errors);
      }
      state.versions.bump(order.id);
      return state.versions.respond(put(state.orders, orderFrom(order, body)));
    },
  ),
  http.post(`${API}/sales-orders/:id/cancel`, ({ params }) => {
    const state = trade();
    const order = state.orders.find(({ id }) => id === params['id'])!;
    state.versions.bump(order.id);
    return state.versions.respond(
      put(state.orders, settleOrder({ ...order, status: 'cancelled' })),
    );
  }),
  http.post<{ id: string }, DeliveryInput>(
    `${API}/sales-orders/:id/delivery-notes`,
    async ({ params, request }) => {
      const state = trade();
      const order = state.orders.find(({ id }) => id === params.id)!;
      const body = await request.json();
      if (!body.lines.length) {
        return invalid({ field: 'lines', code: 'invoice.lines.empty' });
      }
      if (body.deliveredOn < order.orderDate) {
        return invalid({ field: 'deliveredOn', code: 'delivery.before_order' });
      }
      return HttpResponse.json(deliver(state, order, body), { status: 201 });
    },
  ),
  http.post(`${API}/sales-orders/:id/invoice`, ({ params }) => {
    const state = trade();
    const order = state.orders.find(({ id }) => id === params['id'])!;
    const lines = order.lines.filter((line) => pendingInvoice(line) > 0);
    if (!lines.length) {
      return problem(409, 'sales_order.nothing_to_invoice', 'No hay nada que facturar');
    }
    const invoice = createDraft({
      customerId: order.customer.id,
      issueDate: now().slice(0, 10),
      equivalenceSurcharge: order.equivalenceSurcharge,
      lines: lines.map(
        ({ productId, description, unit, unitPrice, discount, taxTypeId, ...line }) => ({
          productId,
          description,
          unit,
          unitPrice,
          discount,
          taxTypeId,
          quantity: String(
            pendingInvoice({
              ...line,
              productId,
              description,
              unit,
              unitPrice,
              discount,
              taxTypeId,
            }),
          ),
        }),
      ),
    });
    for (const line of lines) {
      line.invoicedQuantity = String(Number(line.invoicedQuantity) + pendingInvoice(line));
    }
    state.versions.bump(order.id);
    put(
      state.orders,
      settleOrder({ ...order, invoices: [...order.invoices, { id: invoice.id, number: '' }] }),
    );
    return HttpResponse.json({ invoiceId: invoice.id }, { status: 201 });
  }),

  http.get(`${API}/delivery-notes`, ({ request }) =>
    page(
      request,
      trade()
        .notes.filter((note) => matches(request, note.number, note.customer.name))
        .sort(byNumber),
    ),
  ),
  http.get(`${API}/delivery-notes/:id`, ({ params }) => {
    const note = trade().notes.find(({ id }) => id === params['id']);
    return note
      ? HttpResponse.json(note)
      : problem(404, 'delivery_note.not_found', 'No existe el albarán');
  }),
  http.get(`${API}/delivery-notes/:id/pdf`, ({ params }) =>
    pdf(`${trade().notes.find(({ id }) => id === params['id'])!.number}.pdf`),
  ),
  http.post(`${API}/delivery-notes/:id/void`, ({ params }) => {
    const state = trade();
    const note = state.notes.find(({ id }) => id === params['id'])!;
    const order = state.orders.find(({ id }) => id === note.salesOrder.id)!;
    note.status = 'voided';
    for (const line of note.lines) {
      const target = order.lines.find(({ productId }) => productId === line.productId)!;
      target.deliveredQuantity = String(Number(target.deliveredQuantity) - Number(line.quantity));
    }
    voidMoves(state, note.id);
    put(
      state.orders,
      settleOrder({
        ...order,
        deliveryNotes: order.deliveryNotes.map((candidate) =>
          candidate.id === note.id ? { ...candidate, status: 'voided' } : candidate,
        ),
      }),
    );
    return HttpResponse.json(note);
  }),

  http.get(`${API}/product-families`, () => families()),
  http.put<never, ProductFamilyListInput>(`${API}/product-families`, async ({ request }) => {
    const state = trade();
    if (request.headers.get('If-Match') !== `"${state.familiesVersion}"`) {
      return stale();
    }
    const { items } = await request.json();
    const kept = new Set(items.map((item) => item.id).filter(Boolean));
    const used = (id: string) => db.products.some((product) => product.familyId === id);
    if (state.families.some((family) => !kept.has(family.id) && used(family.id))) {
      return problem(409, 'product_family.in_use', 'La familia tiene productos');
    }
    const names = items.map((item) => item.name.trim().toLowerCase());
    const repeated = names.findIndex((name, i) => names.indexOf(name) !== i);
    if (repeated >= 0) {
      return invalid({
        field: `items[${repeated}].name`,
        code: 'product_family.name.duplicate',
      });
    }
    state.families = items.map((item) => ({
      id: item.id ?? crypto.randomUUID(),
      name: item.name.trim(),
      productCount: 0,
      productIds: [],
    }));
    state.familiesVersion += 1;
    return families();
  }),

  http.get(`${API}/price-lists`, () =>
    HttpResponse.json({
      items: trade().priceLists.map(({ id, name, discount, rules, customers }) => ({
        id,
        name,
        discount,
        ruleCount: rules.length,
        customerCount: customers.length,
      })),
    }),
  ),
  http.post<never, PriceListInput>(`${API}/price-lists`, async ({ request }) => {
    const state = trade();
    const body = await request.json();
    const errors = priceListErrors(body);
    if (errors.length) {
      return invalid(...errors);
    }
    const list = priceListFrom(crypto.randomUUID(), body, now());
    return state.versions.respond(put(state.priceLists, list), 201);
  }),
  http.get(`${API}/price-lists/:id`, ({ params }) => {
    const list = trade().priceLists.find(({ id }) => id === params['id']);
    return list
      ? trade().versions.respond(list)
      : problem(404, 'price_list.not_found', 'No existe la tarifa');
  }),
  http.put<{ id: string }, PriceListInput>(
    `${API}/price-lists/:id`,
    async ({ params, request }) => {
      const state = trade();
      const list = state.priceLists.find(({ id }) => id === params.id)!;
      if (state.versions.isStale(request, list.id)) {
        return stale();
      }
      const body = await request.json();
      const errors = priceListErrors(body, list.id);
      if (errors.length) {
        return invalid(...errors);
      }
      state.versions.bump(list.id);
      return state.versions.respond(
        put(state.priceLists, priceListFrom(list.id, body, list.createdAt)),
      );
    },
  ),
  http.delete(`${API}/price-lists/:id`, ({ params }) => {
    const state = trade();
    state.priceLists = state.priceLists.filter(({ id }) => id !== params['id']);
    return new HttpResponse(null, { status: 204 });
  }),
  http.get(`${API}/products/:id/price`, ({ params, request }) => {
    const product = db.products.find(({ id }) => id === params['id'])!;
    const customerId = param(request, 'customerId');
    const list = trade().priceLists.find(({ customers }) =>
      customers.some(({ id }) => id === customerId),
    );
    const rule =
      list?.rules.find(({ productId }) => productId === product.id) ??
      list?.rules.find(({ familyId }) => !!familyId && familyId === product.familyId);
    const discount = rule ? (rule.discount ?? null) : (list?.discount ?? null);
    const applies = !!list && (!!rule || !!discount);
    return HttpResponse.json({
      unitPrice: rule?.unitPrice ?? eur(product.unitPrice.amount),
      discount,
      priceListId: applies ? list.id : null,
      priceListName: applies ? list.name : null,
    });
  }),
];

function families() {
  const state = trade();
  return HttpResponse.json(
    {
      items: state.families.map(({ id, name }) => ({
        id,
        name,
        productCount: db.products.filter((product) => product.familyId === id).length,
      })),
    },
    { headers: { ETag: `"${state.familiesVersion}"` } },
  );
}

const priceListFrom = (id: string, body: PriceListInput, createdAt: string): PriceList => ({
  id,
  name: body.name.trim(),
  discount: body.discount ?? null,
  rules: body.rules,
  customers: body.customerIds.map(partyOf),
  createdAt,
  updatedAt: now(),
});

function priceListErrors(body: PriceListInput, id?: string): ValidationError[] {
  const seen = new Set<string>();
  return [
    ...(trade().priceLists.some(
      (list) => list.id !== id && list.name.toLowerCase() === body.name.trim().toLowerCase(),
    )
      ? [{ field: 'name', code: 'price_list.name.duplicate' }]
      : []),
    ...body.rules.flatMap((rule, i) => {
      const target = rule.productId ?? rule.familyId ?? '';
      const repeated = seen.has(target);
      seen.add(target);
      return repeated
        ? [{ field: `rules[${i}].productId`, code: 'price_list.rule.duplicate' }]
        : [];
    }),
  ];
}
