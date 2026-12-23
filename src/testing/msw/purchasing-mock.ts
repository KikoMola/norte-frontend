import { HttpResponse, http } from 'msw';

import type {
  GoodsReceiptInput,
  InvoicePaymentInput,
  PurchaseOrder,
  PurchaseOrderInput,
  QuoteSendInput,
  SupplierInvoiceInput,
} from '../../app/api';
import { eur, invalid, matches, now, page, param, pdf, problem, put, stale } from './mock-http';
import { lineErrors } from './sales-mock';
import {
  nextNumber,
  purchaseFrom,
  receive,
  registerInvoice,
  settlePurchase,
  settleSupplierInvoice,
  supplierInvoiceFrom,
  trade,
  voidMoves,
} from './trade-db';

/** Compras (hito 4) simuladas sobre la misma base que ventas: recibir mercancía mueve existencias. */
const API = '/api/v1';
const byNumber = (a: { number: string }, b: { number: string }) => b.number.localeCompare(a.number);
const orderNotFound = () => problem(404, 'purchase_order.not_found', 'No existe el pedido');
const invoiceNotFound = () => problem(404, 'supplier_invoice.not_found', 'No existe la factura');

export const purchasingHandlers = [
  http.get(`${API}/purchase-orders`, ({ request }) => {
    const status = param(request, 'status') ?? 'open';
    const included = (order: PurchaseOrder) =>
      status === 'all' ||
      (status === 'open' && ['draft', 'sent'].includes(order.status)) ||
      (status === 'to_receive' &&
        order.status === 'sent' &&
        ['pending', 'partial'].includes(order.receiptStatus)) ||
      order.status === status;
    return page(
      request,
      trade()
        .purchaseOrders.filter(included)
        .filter((order) => matches(request, order.number, order.supplier.name))
        .sort(byNumber)
        .map((order) => ({ ...order, total: order.totals.total })),
    );
  }),
  http.post<never, PurchaseOrderInput>(`${API}/purchase-orders`, async ({ request }) => {
    const state = trade();
    const body = await request.json();
    const errors = lineErrors(body.lines);
    if (errors.length) {
      return invalid(...errors);
    }
    const order = purchaseFrom(
      {
        id: crypto.randomUUID(),
        number: nextNumber(state, 'PC'),
        status: 'draft',
        createdAt: now(),
      },
      body,
    );
    return state.versions.respond(put(state.purchaseOrders, order), 201);
  }),
  http.get(`${API}/purchase-orders/:id`, ({ params }) => {
    const order = trade().purchaseOrders.find(({ id }) => id === params['id']);
    return order ? trade().versions.respond(order) : orderNotFound();
  }),
  http.put<{ id: string }, PurchaseOrderInput>(
    `${API}/purchase-orders/:id`,
    async ({ params, request }) => {
      const state = trade();
      const order = state.purchaseOrders.find(({ id }) => id === params.id)!;
      if (state.versions.isStale(request, order.id)) {
        return stale();
      }
      const body = await request.json();
      const errors = lineErrors(body.lines);
      if (errors.length) {
        return invalid(...errors);
      }
      state.versions.bump(order.id);
      return state.versions.respond(put(state.purchaseOrders, purchaseFrom(order, body)));
    },
  ),
  http.delete(`${API}/purchase-orders/:id`, ({ params }) => {
    const state = trade();
    state.purchaseOrders = state.purchaseOrders.filter(({ id }) => id !== params['id']);
    return new HttpResponse(null, { status: 204 });
  }),
  http.get(`${API}/purchase-orders/:id/pdf`, ({ params }) =>
    pdf(`${trade().purchaseOrders.find(({ id }) => id === params['id'])!.number}.pdf`),
  ),
  http.post<{ id: string }, QuoteSendInput>(
    `${API}/purchase-orders/:id/send`,
    async ({ params, request }) => {
      const state = trade();
      const order = state.purchaseOrders.find(({ id }) => id === params.id)!;
      const { byEmail, to } = await request.json();
      state.versions.bump(order.id);
      return state.versions.respond(
        put(
          state.purchaseOrders,
          settlePurchase({
            ...order,
            status: 'sent',
            sentAt: now(),
            sentTo: byEmail === false ? null : (to ?? null),
          }),
        ),
      );
    },
  ),
  http.post(`${API}/purchase-orders/:id/cancel`, ({ params }) => {
    const state = trade();
    const order = state.purchaseOrders.find(({ id }) => id === params['id'])!;
    state.versions.bump(order.id);
    return state.versions.respond(put(state.purchaseOrders, { ...order, status: 'cancelled' }));
  }),
  http.post<{ id: string }, GoodsReceiptInput>(
    `${API}/purchase-orders/:id/goods-receipts`,
    async ({ params, request }) => {
      const state = trade();
      const order = state.purchaseOrders.find(({ id }) => id === params.id)!;
      if (order.status !== 'sent') {
        return problem(409, 'purchase_order.not_sent', 'El pedido no está enviado');
      }
      return HttpResponse.json(receive(state, order, await request.json()), { status: 201 });
    },
  ),

  http.get(`${API}/goods-receipts`, ({ request }) =>
    page(
      request,
      trade()
        .receipts.filter((receipt) => matches(request, receipt.number, receipt.supplier.name))
        .sort(byNumber),
    ),
  ),
  http.get(`${API}/goods-receipts/:id`, ({ params }) => {
    const receipt = trade().receipts.find(({ id }) => id === params['id']);
    return receipt
      ? HttpResponse.json(receipt)
      : problem(404, 'goods_receipt.not_found', 'No existe la recepción');
  }),
  http.post(`${API}/goods-receipts/:id/void`, ({ params }) => {
    const state = trade();
    const receipt = state.receipts.find(({ id }) => id === params['id'])!;
    const order = state.purchaseOrders.find(({ id }) => id === receipt.purchaseOrder.id)!;
    receipt.status = 'voided';
    for (const line of receipt.lines) {
      const target = order.lines.find(({ productId }) => productId === line.productId)!;
      target.receivedQuantity = String(Number(target.receivedQuantity) - Number(line.quantity));
    }
    voidMoves(state, receipt.id);
    put(
      state.purchaseOrders,
      settlePurchase({
        ...order,
        status: 'sent',
        goodsReceipts: order.goodsReceipts.map((candidate) =>
          candidate.id === receipt.id ? { ...candidate, status: 'voided' } : candidate,
        ),
      }),
    );
    return HttpResponse.json(receipt);
  }),

  http.get(`${API}/supplier-invoices`, ({ request }) => {
    const status = param(request, 'status') ?? 'all';
    return page(
      request,
      trade()
        .supplierInvoices.filter(
          (invoice) =>
            status === 'all' ||
            invoice.status === status ||
            (invoice.status === 'registered' &&
              (status === 'paid') === (invoice.paymentStatus === 'paid') &&
              ['paid', 'unpaid'].includes(status)),
        )
        .filter((invoice) =>
          matches(request, invoice.number, invoice.supplierNumber, invoice.supplier.name),
        )
        .sort((a, b) => b.issueDate.localeCompare(a.issueDate))
        .map((invoice) => ({
          ...invoice,
          total: invoice.totals.total,
          outstanding: invoice.totals.outstanding,
          nextDueDate: invoice.paymentStatus === 'paid' ? null : (invoice.dues[0]?.date ?? null),
        })),
    );
  }),
  http.post<never, SupplierInvoiceInput>(`${API}/supplier-invoices`, async ({ request }) => {
    const state = trade();
    const body = await request.json();
    if (isRepeated(body)) {
      return repeatedNumber();
    }
    const errors = lineErrors(body.lines);
    if (errors.length) {
      return invalid(...errors);
    }
    const invoice = supplierInvoiceFrom(
      {
        id: crypto.randomUUID(),
        number: nextNumber(state, 'FR'),
        status: 'draft',
        createdAt: now(),
      },
      body,
      state,
    );
    const order = state.purchaseOrders.find(({ id }) => id === body.purchaseOrderId);
    order?.invoices.push({ id: invoice.id, number: invoice.number });
    return state.versions.respond(put(state.supplierInvoices, invoice), 201);
  }),
  http.get(`${API}/supplier-invoices/:id`, ({ params }) => {
    const invoice = trade().supplierInvoices.find(({ id }) => id === params['id']);
    return invoice ? trade().versions.respond(invoice) : invoiceNotFound();
  }),
  http.put<{ id: string }, SupplierInvoiceInput>(
    `${API}/supplier-invoices/:id`,
    async ({ params, request }) => {
      const state = trade();
      const invoice = state.supplierInvoices.find(({ id }) => id === params.id)!;
      if (state.versions.isStale(request, invoice.id)) {
        return stale();
      }
      const body = await request.json();
      if (isRepeated(body, invoice.id)) {
        return repeatedNumber();
      }
      const errors = lineErrors(body.lines);
      if (errors.length) {
        return invalid(...errors);
      }
      state.versions.bump(invoice.id);
      return state.versions.respond(
        put(state.supplierInvoices, supplierInvoiceFrom(invoice, body, state)),
      );
    },
  ),
  http.delete(`${API}/supplier-invoices/:id`, ({ params }) => {
    const state = trade();
    state.supplierInvoices = state.supplierInvoices.filter(({ id }) => id !== params['id']);
    for (const order of state.purchaseOrders) {
      order.invoices = order.invoices.filter(({ id }) => id !== params['id']);
    }
    return new HttpResponse(null, { status: 204 });
  }),
  http.post(`${API}/supplier-invoices/:id/register`, ({ params }) => {
    const state = trade();
    const invoice = state.supplierInvoices.find(({ id }) => id === params['id'])!;
    state.versions.bump(invoice.id);
    return state.versions.respond(put(state.supplierInvoices, registerInvoice(invoice)));
  }),
  http.post(`${API}/supplier-invoices/:id/void`, ({ params }) => {
    const state = trade();
    const invoice = state.supplierInvoices.find(({ id }) => id === params['id'])!;
    if (invoice.payments.length) {
      return problem(409, 'supplier_invoice.paid', 'La factura tiene pagos');
    }
    state.versions.bump(invoice.id);
    return state.versions.respond(
      put(
        state.supplierInvoices,
        settleSupplierInvoice({ ...invoice, status: 'voided', dues: [] }),
      ),
    );
  }),
  http.post<{ id: string }, InvoicePaymentInput>(
    `${API}/supplier-invoices/:id/payments`,
    async ({ params, request }) => {
      const state = trade();
      const invoice = state.supplierInvoices.find(({ id }) => id === params.id)!;
      const body = await request.json();
      if (Number(body.amount.amount) > Number(invoice.totals.outstanding.amount)) {
        return invalid({ field: 'amount', code: 'payment.amount.exceeds' });
      }
      state.versions.bump(invoice.id);
      const paid = settleSupplierInvoice({
        ...invoice,
        payments: [
          ...invoice.payments,
          {
            id: crypto.randomUUID(),
            paidOn: body.paidOn,
            amount: eur(body.amount.amount),
            paymentMethodId: body.paymentMethodId ?? null,
            note: body.note ?? null,
          },
        ],
      });
      return state.versions.respond(put(state.supplierInvoices, paid), 201);
    },
  ),
  http.delete(`${API}/supplier-invoices/:id/payments/:paymentId`, ({ params }) => {
    const state = trade();
    const invoice = state.supplierInvoices.find(({ id }) => id === params['id'])!;
    state.versions.bump(invoice.id);
    return state.versions.respond(
      put(
        state.supplierInvoices,
        settleSupplierInvoice({
          ...invoice,
          payments: invoice.payments.filter(({ id }) => id !== params['paymentId']),
        }),
      ),
    );
  }),
];

/** Un proveedor no repite número: el backend responde 409 con su código, no un error de validación. */
function isRepeated(body: SupplierInvoiceInput, id?: string): boolean {
  return trade().supplierInvoices.some(
    (invoice) =>
      invoice.id !== id &&
      invoice.status !== 'voided' &&
      invoice.supplier.id === body.supplierId &&
      invoice.supplierNumber.toLowerCase() === body.supplierNumber.toLowerCase(),
  );
}
const repeatedNumber = () =>
  problem(409, 'supplier_invoice.number.duplicate', 'Ya está registrada esa factura');
