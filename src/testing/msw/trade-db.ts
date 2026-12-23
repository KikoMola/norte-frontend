import type {
  DeliveryNote,
  DocumentLineInput,
  DocumentTotals,
  FulfilmentStatus,
  GoodsReceipt,
  InvoiceDraftInput,
  PriceList,
  ProductFamily,
  PurchaseOrder,
  Quote,
  SalesOrder,
  StockMovement,
  SupplierInvoice,
  Warehouse,
} from '../../app/api';
import { db } from './db';
import { price } from './invoices-mock';
import { Versions, daysFromToday, eur, now } from './mock-http';
import { VAT_GENERAL_ID } from './settings-seed';

/**
 * Ventas, compras, tarifas e inventario simulados, con las relaciones que ve la interfaz: aceptar un presupuesto crea el
 * pedido, entregarlo mueve existencias, facturarlo crea el borrador… Se siembra la primera vez que se usa.
 */
export interface TradeDb {
  versions: Versions;
  counters: Record<string, number>;
  families: (ProductFamily & { productIds: string[] })[];
  familiesVersion: number;
  priceLists: PriceList[];
  quotes: Quote[];
  orders: SalesOrder[];
  notes: DeliveryNote[];
  purchaseOrders: PurchaseOrder[];
  receipts: GoodsReceipt[];
  supplierInvoices: SupplierInvoice[];
  warehouses: Warehouse[];
  movements: StockMovement[];
}

let current: TradeDb | null = null;
export const trade = (): TradeDb => (current ??= seed());
export const resetTrade = (): void => void (current = null);

export function nextNumber(state: TradeDb, prefix: string): string {
  const year = new Date().getFullYear();
  state.counters[prefix] = (state.counters[prefix] ?? 0) + 1;
  return `${prefix}${year}-${String(state.counters[prefix]).padStart(5, '0')}`;
}

export const partyOf = (id: string) => {
  const company = db.companies.find((candidate) => candidate.id === id)!;
  return { id, name: company.name };
};

export function amounts(input: {
  lines: DocumentLineInput[];
  date: string;
  equivalenceSurcharge?: boolean;
  withholdingTaxTypeId?: string | null;
}) {
  const priced = price({
    issueDate: input.date,
    lines: input.lines,
    equivalenceSurcharge: input.equivalenceSurcharge,
    withholdingTaxTypeId: input.withholdingTaxTypeId,
  } as InvoiceDraftInput);
  const euros = (cents: bigint) => eur(Number(cents) / 100);
  const totals: DocumentTotals = {
    base: euros(priced.base),
    vat: euros(priced.vat),
    surcharge: euros(priced.surcharge),
    withholding: euros(priced.withholding),
    total: euros(priced.total),
  };
  return { lines: priced.lines, taxes: priced.taxes, totals };
}

export function fulfilment(done: number, total: number): FulfilmentStatus {
  if (total === 0) {
    return 'not_needed';
  }
  return done <= 0 ? 'pending' : done >= total ? 'done' : 'partial';
}

export const isGoods = (productId: string | null | undefined) =>
  db.products.find((product) => product.id === productId)?.kind === 'product';

/** Estados del pedido a partir de lo entregado y facturado de sus líneas. */
export function settleOrder(order: SalesOrder): SalesOrder {
  const goods = order.lines.filter((line) => line.needsDelivery);
  const sum = (
    lines: typeof order.lines,
    key: 'quantity' | 'deliveredQuantity' | 'invoicedQuantity',
  ) => lines.reduce((total, line) => total + Number(line[key]), 0);
  const deliveryStatus = fulfilment(sum(goods, 'deliveredQuantity'), sum(goods, 'quantity'));
  const invoicingStatus = fulfilment(
    sum(order.lines, 'invoicedQuantity'),
    sum(order.lines, 'quantity'),
  );
  return {
    ...order,
    deliveryStatus,
    invoicingStatus,
    invoiceable:
      order.status !== 'cancelled' && order.lines.some((line) => pendingInvoice(line) > 0),
    status:
      order.status === 'cancelled'
        ? 'cancelled'
        : invoicingStatus === 'done' && ['done', 'not_needed'].includes(deliveryStatus)
          ? 'completed'
          : 'confirmed',
  };
}

export const pendingInvoice = (line: SalesOrder['lines'][number]) =>
  Number(line.needsDelivery ? line.deliveredQuantity : line.quantity) -
  Number(line.invoicedQuantity);

export function settlePurchase(order: PurchaseOrder): PurchaseOrder {
  const goods = order.lines.filter((line) => line.needsReceipt);
  const receiptStatus = fulfilment(
    goods.reduce((total, line) => total + Number(line.receivedQuantity), 0),
    goods.reduce((total, line) => total + Number(line.quantity), 0),
  );
  return {
    ...order,
    receiptStatus,
    status: order.status === 'sent' && receiptStatus === 'done' ? 'completed' : order.status,
  };
}

export const quoteFrom = (
  base: Pick<Quote, 'id' | 'number' | 'status' | 'createdAt'> & Partial<Quote>,
  input: {
    customerId: string;
    issueDate: string;
    validUntil: string;
    opportunityId?: string | null;
    equivalenceSurcharge?: boolean;
    notes?: string | null;
    lines: DocumentLineInput[];
  },
): Quote => ({
  sentAt: null,
  sentTo: null,
  closedAt: null,
  salesOrder: null,
  rejectionReason: null,
  ...base,
  expired:
    (base.status === 'draft' || base.status === 'sent') && input.validUntil < daysFromToday(0),
  customer: partyOf(input.customerId),
  issueDate: input.issueDate,
  validUntil: input.validUntil,
  opportunityId: input.opportunityId ?? null,
  equivalenceSurcharge: !!input.equivalenceSurcharge,
  notes: input.notes ?? null,
  ...amounts({ ...input, date: input.issueDate }),
  updatedAt: now(),
});

export const orderFrom = (
  base: Pick<SalesOrder, 'id' | 'number' | 'createdAt'> & Partial<SalesOrder>,
  input: {
    customerId: string;
    orderDate: string;
    expectedDate?: string | null;
    customerReference?: string | null;
    equivalenceSurcharge?: boolean;
    notes?: string | null;
    lines: DocumentLineInput[];
  },
): SalesOrder => {
  const priced = amounts({ ...input, date: input.orderDate });
  return settleOrder({
    quote: null,
    deliveryNotes: [],
    invoices: [],
    status: 'confirmed',
    deliveryStatus: 'pending',
    invoicingStatus: 'pending',
    invoiceable: false,
    ...base,
    customer: partyOf(input.customerId),
    orderDate: input.orderDate,
    expectedDate: input.expectedDate ?? null,
    customerReference: input.customerReference ?? null,
    equivalenceSurcharge: !!input.equivalenceSurcharge,
    notes: input.notes ?? null,
    ...priced,
    lines: priced.lines.map((line) => ({
      ...line,
      id: crypto.randomUUID(),
      needsDelivery: isGoods(line.productId),
      deliveredQuantity: '0',
      invoicedQuantity: '0',
    })),
    updatedAt: now(),
  });
};

export const purchaseFrom = (
  base: Pick<PurchaseOrder, 'id' | 'number' | 'status' | 'createdAt'> & Partial<PurchaseOrder>,
  input: {
    supplierId: string;
    orderDate: string;
    expectedDate?: string | null;
    notes?: string | null;
    lines: DocumentLineInput[];
  },
): PurchaseOrder => {
  const priced = amounts({ ...input, date: input.orderDate });
  return settlePurchase({
    goodsReceipts: [],
    invoices: [],
    sentAt: null,
    sentTo: null,
    receiptStatus: 'pending',
    ...base,
    supplier: partyOf(input.supplierId),
    orderDate: input.orderDate,
    expectedDate: input.expectedDate ?? null,
    notes: input.notes ?? null,
    ...priced,
    lines: priced.lines.map((line) => ({
      ...line,
      id: crypto.randomUUID(),
      needsReceipt: isGoods(line.productId),
      receivedQuantity: '0',
    })),
    updatedAt: now(),
  });
};

/** Entrega (o recibe) cantidades de un pedido: crea el documento, apunta lo servido y mueve las existencias. */
export function deliver(
  state: TradeDb,
  order: SalesOrder,
  input: {
    deliveredOn: string;
    notes?: string | null;
    lines: { orderLineId: string; quantity: string }[];
  },
): DeliveryNote {
  const served = input.lines.map(({ orderLineId, quantity }) => ({
    line: order.lines.find((line) => line.id === orderLineId)!,
    quantity,
  }));
  const note: DeliveryNote = {
    id: crypto.randomUUID(),
    number: nextNumber(state, 'A'),
    status: 'delivered',
    customer: order.customer,
    address: db.companies.find((company) => company.id === order.customer.id)!.address,
    salesOrder: { id: order.id, number: order.number },
    deliveredOn: input.deliveredOn,
    notes: input.notes ?? null,
    lines: served.map(({ line, quantity }) => ({
      productId: line.productId,
      description: line.description,
      unit: line.unit,
      quantity,
    })),
    createdAt: now(),
  };
  state.notes.push(note);
  for (const { line, quantity } of served) {
    line.deliveredQuantity = String(Number(line.deliveredQuantity) + Number(quantity));
    move(state, 'delivery', line.productId, -Number(quantity), input.deliveredOn, note);
  }
  const summary = {
    id: note.id,
    number: note.number,
    status: note.status,
    customer: note.customer,
    salesOrder: note.salesOrder,
    deliveredOn: note.deliveredOn,
  };
  Object.assign(order, settleOrder({ ...order, deliveryNotes: [...order.deliveryNotes, summary] }));
  state.versions.bump(order.id);
  return note;
}

export function receive(
  state: TradeDb,
  order: PurchaseOrder,
  input: {
    receivedOn: string;
    supplierReference?: string | null;
    notes?: string | null;
    lines: { orderLineId: string; quantity: string }[];
  },
): GoodsReceipt {
  const served = input.lines.map(({ orderLineId, quantity }) => ({
    line: order.lines.find((line) => line.id === orderLineId)!,
    quantity,
  }));
  const receipt: GoodsReceipt = {
    id: crypto.randomUUID(),
    number: nextNumber(state, 'RC'),
    status: 'received',
    supplier: order.supplier,
    purchaseOrder: { id: order.id, number: order.number },
    receivedOn: input.receivedOn,
    supplierReference: input.supplierReference ?? null,
    notes: input.notes ?? null,
    lines: served.map(({ line, quantity }) => ({
      productId: line.productId,
      description: line.description,
      unit: line.unit,
      quantity,
    })),
    createdAt: now(),
  };
  state.receipts.push(receipt);
  for (const { line, quantity } of served) {
    line.receivedQuantity = String(Number(line.receivedQuantity) + Number(quantity));
    move(state, 'receipt', line.productId, Number(quantity), input.receivedOn, receipt);
  }
  const summary = {
    id: receipt.id,
    number: receipt.number,
    status: receipt.status,
    supplier: receipt.supplier,
    purchaseOrder: receipt.purchaseOrder,
    receivedOn: receipt.receivedOn,
  };
  Object.assign(
    order,
    settlePurchase({ ...order, goodsReceipts: [...order.goodsReceipts, summary] }),
  );
  state.versions.bump(order.id);
  return receipt;
}

export function move(
  state: TradeDb,
  kind: StockMovement['kind'],
  productId: string | null | undefined,
  quantity: number,
  date: string,
  document?: { id: string; number: string } | null,
  warehouseId = state.warehouses.find((warehouse) => warehouse.isDefault)!.id,
  note: string | null = null,
): StockMovement | null {
  const product = db.products.find((candidate) => candidate.id === productId);
  if (!product || product.kind !== 'product') {
    return null;
  }
  const { id, name } = state.warehouses.find((warehouse) => warehouse.id === warehouseId)!;
  const movement: StockMovement = {
    id: crypto.randomUUID(),
    date,
    kind,
    product: {
      id: product.id,
      reference: product.reference,
      name: product.name,
      unit: product.unit,
    },
    warehouse: { id, name },
    quantity: String(quantity),
    document: document ? { id: document.id, number: document.number } : null,
    voided: false,
    note,
    createdAt: new Date(Date.now() + state.movements.length).toISOString(),
  };
  state.movements.push(movement);
  return movement;
}

/** Deshace los movimientos de un documento anulado. */
export function voidMoves(state: TradeDb, documentId: string): void {
  state.movements = state.movements.map((movement) =>
    movement.document?.id === documentId ? { ...movement, voided: true } : movement,
  );
}

/** Líneas sin pagar todavía de una factura de proveedor: estado y vencida, como en las emitidas. */
export function settleSupplierInvoice(invoice: SupplierInvoice): SupplierInvoice {
  const total = Number(invoice.totals.total.amount);
  const paid = invoice.payments.reduce((sum, payment) => sum + Number(payment.amount.amount), 0);
  const left = +(total - paid).toFixed(2);
  return {
    ...invoice,
    totals: {
      ...invoice.totals,
      paid: eur(paid),
      outstanding: eur(invoice.status === 'voided' ? 0 : left),
    },
    paymentStatus: left <= 0 ? 'paid' : paid > 0 ? 'partial' : 'unpaid',
    overdue:
      invoice.status === 'registered' &&
      left > 0 &&
      invoice.dues.some((due) => due.date < daysFromToday(0)),
  };
}

export const supplierInvoiceFrom = (
  base: Pick<SupplierInvoice, 'id' | 'number' | 'status' | 'createdAt'> & Partial<SupplierInvoice>,
  input: {
    supplierId: string;
    supplierNumber: string;
    issueDate: string;
    purchaseOrderId?: string | null;
    paymentMethodId?: string | null;
    withholdingTaxTypeId?: string | null;
    notes?: string | null;
    lines: DocumentLineInput[];
  },
  state?: TradeDb,
): SupplierInvoice => {
  const priced = amounts({ ...input, date: input.issueDate });
  const order = state?.purchaseOrders.find((candidate) => candidate.id === input.purchaseOrderId);
  return settleSupplierInvoice({
    dues: [],
    payments: [],
    registeredAt: null,
    paymentStatus: 'unpaid',
    overdue: false,
    ...base,
    supplier: partyOf(input.supplierId),
    supplierNumber: input.supplierNumber,
    issueDate: input.issueDate,
    purchaseOrder: order ? { id: order.id, number: order.number } : null,
    paymentMethodId: input.paymentMethodId ?? null,
    withholdingTaxTypeId: input.withholdingTaxTypeId ?? null,
    notes: input.notes ?? null,
    ...priced,
    totals: { ...priced.totals, paid: eur(0), outstanding: priced.totals.total },
    updatedAt: now(),
  });
};

/** Registrar la factura: sus vencimientos salen de la forma de pago. */
export function registerInvoice(invoice: SupplierInvoice): SupplierInvoice {
  const method =
    db.paymentMethods.find((candidate) => candidate.id === invoice.paymentMethodId) ??
    db.paymentMethods.find((candidate) => candidate.isDefault)!;
  const total = Number(invoice.totals.total.amount);
  return settleSupplierInvoice({
    ...invoice,
    status: 'registered',
    registeredAt: now(),
    paymentMethodId: method.id,
    dues: method.installments.map(({ days, percentage }) => {
      const date = new Date(`${invoice.issueDate}T00:00:00Z`);
      date.setUTCDate(date.getUTCDate() + days);
      return {
        date: date.toISOString().slice(0, 10),
        amount: eur((total * Number(percentage)) / 100),
      };
    }),
  });
}

function seed(): TradeDb {
  const company = (name: string) => db.companies.find((c) => c.name.startsWith(name))?.id;
  const product = (reference: string) => db.products.find((p) => p.reference === reference);
  const line = (reference: string, quantity: string, unitPrice?: string, discount?: string) => {
    const found = product(reference)!;
    return {
      productId: found.id,
      description: found.name,
      quantity,
      unit: found.unit,
      unitPrice: { amount: unitPrice ?? found.unitPrice.amount, currency: 'EUR' },
      discount: discount ?? null,
      taxTypeId: VAT_GENERAL_ID,
    } satisfies DocumentLineInput;
  };
  const state: TradeDb = {
    versions: new Versions(),
    counters: {},
    families: [],
    familiesVersion: 0,
    priceLists: [],
    quotes: [],
    orders: [],
    notes: [],
    purchaseOrders: [],
    receipts: [],
    supplierInvoices: [],
    warehouses: [
      {
        id: 'a0000000-0000-4000-8000-000000000001',
        name: 'Almacén central',
        address: 'Polígono El Oliveral, nave 7, Ribarroja del Turia',
        isDefault: true,
        archived: false,
      },
      {
        id: 'a0000000-0000-4000-8000-000000000002',
        name: 'Tienda',
        address: 'Calle Mayor 1, Valencia',
        isDefault: false,
        archived: false,
      },
    ],
    movements: [],
  };
  const [acme, globex, ebro, duero, turia] = [
    company('Acme'),
    company('Globex'),
    company('Talleres'),
    company('Construcciones'),
    company('Distribuciones'),
  ];
  // Un test puede sustituir empresas o productos: sin los de ejemplo, se empieza en blanco.
  if (!acme || !globex || !ebro || !duero || !turia || !product('CEM-25')) {
    return state;
  }
  const store = state.warehouses[1].id;
  state.families = [
    {
      id: 'f0000000-0000-4000-8000-000000000001',
      name: 'Materiales',
      productCount: 4,
      productIds: ['AZU-20', 'CEM-25', 'TUB-40', 'PIN-15'].map((ref) => product(ref)!.id),
    },
    {
      id: 'f0000000-0000-4000-8000-000000000002',
      name: 'Mano de obra',
      productCount: 2,
      productIds: ['HOR-01', 'MANT-M'].map((ref) => product(ref)!.id),
    },
  ];
  for (const family of state.families) {
    db.products = db.products.map((candidate) =>
      family.productIds.includes(candidate.id) ? { ...candidate, familyId: family.id } : candidate,
    );
  }
  state.priceLists = [
    {
      id: 'e0000000-0000-4000-8000-000000000001',
      name: 'Constructoras',
      discount: '5',
      rules: [
        {
          productId: product('AZU-20')!.id,
          familyId: null,
          unitPrice: { amount: '16.90', currency: 'EUR' },
          discount: null,
        },
        { productId: null, familyId: state.families[1].id, unitPrice: null, discount: '10' },
      ],
      customers: [partyOf(duero)],
      createdAt: now(),
      updatedAt: now(),
    },
  ];

  // Existencias iniciales: un recuento en cada almacén.
  const opening = daysFromToday(-60);
  const count = (reference: string, quantity: number, warehouse?: string) =>
    move(
      state,
      'adjustment',
      product(reference)!.id,
      quantity,
      opening,
      null,
      warehouse,
      'Recuento inicial',
    );
  count('AZU-20', 320);
  count('CEM-25', 140);
  count('TUB-40', 90);
  count('PIN-15', 12);
  count('AZU-20', 24, store);
  count('PIN-15', 6, store);

  const order = (
    customerId: string,
    days: number,
    lines: DocumentLineInput[],
    extra: { expectedDate?: string; customerReference?: string } = {},
  ) => {
    const created = orderFrom(
      { id: crypto.randomUUID(), number: nextNumber(state, 'PV'), createdAt: now() },
      { customerId, orderDate: daysFromToday(days), lines, ...extra },
    );
    state.orders.push(created);
    return created;
  };
  const all = (created: SalesOrder | PurchaseOrder, share = 1) =>
    created.lines
      .filter((l) => ('needsDelivery' in l ? l.needsDelivery : l.needsReceipt))
      .map((l) => ({
        orderLineId: l.id,
        quantity: String(Math.round(Number(l.quantity) * share)),
      }));

  const first = order(ebro, -34, [line('TUB-40', '40'), line('HOR-01', '6')]);
  deliver(state, first, { deliveredOn: daysFromToday(-30), lines: all(first) });
  const second = order(duero, -12, [line('AZU-20', '180', '16.90'), line('CEM-25', '60')], {
    expectedDate: daysFromToday(3),
    customerReference: 'OBRA-114',
  });
  deliver(state, second, { deliveredOn: daysFromToday(-5), lines: all(second, 0.5) });
  order(acme, -3, [line('PIN-15', '20'), line('HOR-01', '16')], {
    expectedDate: daysFromToday(9),
  });

  const quote = (
    customerId: string,
    status: Quote['status'],
    days: number,
    lines: DocumentLineInput[],
    extra: Partial<Quote> = {},
  ) =>
    state.quotes.push(
      quoteFrom(
        {
          id: crypto.randomUUID(),
          number: nextNumber(state, 'P'),
          status,
          createdAt: now(),
          ...extra,
        },
        {
          customerId,
          issueDate: daysFromToday(days),
          validUntil: daysFromToday(days + 30),
          lines,
        },
      ),
    );
  quote(turia, 'sent', -41, [line('MANT-M', '12', undefined, '5')], {
    sentAt: `${daysFromToday(-41)}T10:12:00Z`,
    sentTo: 'compras@turia.test',
  });
  quote(globex, 'rejected', -26, [line('AZU-20', '60'), line('HOR-01', '20')], {
    sentAt: `${daysFromToday(-25)}T09:00:00Z`,
    closedAt: `${daysFromToday(-18)}T12:30:00Z`,
    rejectionReason: 'El plazo de entrega no les encaja',
  });
  quote(acme, 'sent', -6, [line('AZU-20', '85'), line('CEM-25', '24'), line('HOR-01', '32')], {
    sentAt: `${daysFromToday(-6)}T16:40:00Z`,
    sentTo: 'facturas@acme.test',
  });
  quote(ebro, 'draft', -1, [line('PIN-15', '8'), line('HOR-01', '12')]);

  const purchase = (
    supplierId: string,
    status: PurchaseOrder['status'],
    days: number,
    lines: DocumentLineInput[],
    expected: number,
  ) => {
    const created = purchaseFrom(
      {
        id: crypto.randomUUID(),
        number: nextNumber(state, 'PC'),
        status,
        createdAt: now(),
        sentAt: status === 'draft' ? null : `${daysFromToday(days)}T11:00:00Z`,
        sentTo: status === 'draft' ? null : 'pedidos@proveedor.test',
      },
      { supplierId, orderDate: daysFromToday(days), expectedDate: daysFromToday(expected), lines },
    );
    state.purchaseOrders.push(created);
    return created;
  };
  const done = purchase(turia, 'sent', -28, [line('AZU-20', '200', '9.80')], -20);
  receive(state, done, {
    receivedOn: daysFromToday(-20),
    supplierReference: 'ALB-7731',
    lines: all(done),
  });
  const partly = purchase(
    duero,
    'sent',
    -9,
    [line('CEM-25', '100', '3.95'), line('TUB-40', '150', '1.60')],
    2,
  );
  receive(state, partly, { receivedOn: daysFromToday(-2), lines: [all(partly)[0]] });
  purchase(turia, 'draft', 0, [line('PIN-15', '30', '31.20')], 10);

  const bill = (
    supplierId: string,
    supplierNumber: string,
    days: number,
    lines: DocumentLineInput[],
    order?: PurchaseOrder,
  ) => {
    const draft = supplierInvoiceFrom(
      {
        id: crypto.randomUUID(),
        number: nextNumber(state, 'FR'),
        status: 'draft',
        createdAt: now(),
      },
      {
        supplierId,
        supplierNumber,
        issueDate: daysFromToday(days),
        purchaseOrderId: order?.id,
        paymentMethodId: '7b2f0000-0000-4000-8000-000000000002',
        lines,
      },
      state,
    );
    state.supplierInvoices.push(draft);
    if (order) {
      order.invoices.push({ id: draft.id, number: draft.number });
    }
    return draft;
  };
  const replace = (invoice: SupplierInvoice) =>
    (state.supplierInvoices = state.supplierInvoices.map((candidate) =>
      candidate.id === invoice.id ? invoice : candidate,
    ));
  const paid = registerInvoice(bill(duero, 'D-1180', -58, [line('CEM-25', '140', '4.05')]));
  replace(
    settleSupplierInvoice({
      ...paid,
      payments: [
        {
          id: crypto.randomUUID(),
          paidOn: daysFromToday(-28),
          amount: paid.totals.total,
          paymentMethodId: paid.paymentMethodId,
          note: null,
        },
      ],
    }),
  );
  replace(registerInvoice(bill(turia, '2026/4471', -36, [line('PIN-15', '18', '30.50')])));
  replace(registerInvoice(bill(turia, '2026/4602', -19, [line('AZU-20', '200', '9.80')], done)));
  bill(duero, 'D-1244', -2, [line('CEM-25', '100', '3.95')], partly);
  return state;
}
