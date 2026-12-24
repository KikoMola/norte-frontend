import { HttpResponse, http } from 'msw';

import type {
  Product,
  StockAdjustmentInput,
  StockItem,
  StockMovement,
  StockTransferInput,
  Warehouse,
  WarehouseInput,
} from '../../app/api';
import { db } from './db';
import { invalid, matches, page, param, problem, put, stale } from './mock-http';
import { move, trade } from './trade-db';

const API = '/api/v1';

/** Inventario simulado: las existencias se calculan sumando los movimientos que dejan ventas, compras y recuentos. */
const alive = () => trade().movements.filter((movement) => !movement.voided);
const onHand = (productId: string, warehouseId?: string) =>
  alive()
    .filter(
      (movement) =>
        movement.product.id === productId &&
        (!warehouseId || movement.warehouse.id === warehouseId),
    )
    .reduce((sum, movement) => sum + Number(movement.quantity), 0);

function toStock(product: Product): StockItem {
  const state = trade();
  const pending = (
    lines: { productId?: string | null; quantity: string }[],
    done: (index: number) => string,
  ) =>
    lines.reduce(
      (sum, line, index) =>
        line.productId === product.id ? sum + Number(line.quantity) - Number(done(index)) : sum,
      0,
    );
  const reserved = state.orders
    .filter((order) => order.status === 'confirmed')
    .reduce((sum, { lines }) => sum + pending(lines, (i) => lines[i].deliveredQuantity), 0);
  const incoming = state.purchaseOrders
    .filter((order) => order.status === 'sent')
    .reduce((sum, { lines }) => sum + pending(lines, (i) => lines[i].receivedQuantity), 0);
  const total = onHand(product.id);
  return {
    product: {
      id: product.id,
      reference: product.reference,
      name: product.name,
      unit: product.unit,
    },
    onHand: String(total),
    reserved: String(reserved),
    incoming: String(incoming),
    available: String(total - reserved),
  };
}

function warehouseError(body: WarehouseInput, id?: string) {
  const state = trade();
  if (state.warehouses.some((other) => other.id !== id && other.name === body.name)) {
    return invalid({ field: 'name', code: 'warehouse.name.duplicate' });
  }
  if (body.archived && alive().some((movement) => movement.warehouse.id === id)) {
    return invalid({ field: 'archived', code: 'warehouse.not_empty' });
  }
  const current = state.warehouses.find((warehouse) => warehouse.id === id);
  return current?.isDefault && !body.isDefault
    ? invalid({ field: 'isDefault', code: 'warehouse.default' })
    : null;
}
function saveWarehouse(body: WarehouseInput, id: string): Warehouse {
  const state = trade();
  if (body.isDefault) {
    state.warehouses = state.warehouses.map((other) => ({ ...other, isDefault: false }));
  }
  return put(state.warehouses, {
    id,
    name: body.name,
    address: body.address ?? null,
    isDefault: body.isDefault ?? false,
    archived: body.archived ?? false,
  });
}
const notFound = () => problem(404, 'resource.not_found', 'No encontrado');

export const inventoryHandlers = [
  http.get(`${API}/stock`, ({ request }) => {
    // Antes de leer los productos: sembrar los movimientos les pone la familia.
    trade();
    const limit = Number(param(request, 'limit') ?? 50);
    const found = db.products
      .filter((product) => product.kind === 'product' && !product.archived)
      .filter((product) => matches(request, product.name, product.reference))
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(toStock)
      .filter((item) => param(request, 'status') !== 'short' || Number(item.available) < 0);
    return HttpResponse.json({ items: found.slice(0, limit), hasMore: found.length > limit });
  }),
  http.get(`${API}/products/:id/stock`, ({ params }) => {
    const { warehouses } = trade();
    const product = db.products.find(({ id }) => id === params['id']);
    return product
      ? HttpResponse.json({
          stock: toStock(product),
          warehouses: warehouses
            .filter((warehouse) => !warehouse.archived)
            .map(({ id, name }) => ({
              warehouse: { id, name },
              onHand: String(onHand(product.id, id)),
            })),
        })
      : notFound();
  }),
  http.get(`${API}/stock-movements`, ({ request }) => {
    const kind = param(request, 'kind') ?? 'all';
    const productId = param(request, 'productId');
    const warehouseId = param(request, 'warehouseId');
    return page(
      request,
      trade()
        .movements.filter(
          (movement) =>
            (kind === 'all' || movement.kind === kind) &&
            (!productId || movement.product.id === productId) &&
            (!warehouseId || movement.warehouse.id === warehouseId),
        )
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
    );
  }),
  http.post<never, StockAdjustmentInput>(`${API}/stock-adjustments`, async ({ request }) => {
    const { warehouseId, date, note, lines } = await request.json();
    const items = lines
      .map(({ productId, quantity }) => {
        const difference = Number(quantity) - onHand(productId, warehouseId);
        return difference
          ? move(trade(), 'adjustment', productId, difference, date, null, warehouseId, note)
          : null;
      })
      .filter((movement): movement is StockMovement => !!movement);
    return HttpResponse.json({ items }, { status: 201 });
  }),
  http.post<never, StockTransferInput>(`${API}/stock-transfers`, async ({ request }) => {
    const body = await request.json();
    if (body.fromWarehouseId === body.toWarehouseId) {
      return invalid({ field: 'toWarehouseId', code: 'stock_transfer.same_warehouse' });
    }
    const missing = body.lines.findIndex(
      ({ productId, quantity }) => Number(quantity) > onHand(productId, body.fromWarehouseId),
    );
    if (missing >= 0) {
      return invalid({ field: `lines[${missing}].quantity`, code: 'stock.insufficient' });
    }
    const items = body.lines.flatMap(({ productId, quantity }) =>
      (
        [
          [body.fromWarehouseId, -Number(quantity)],
          [body.toWarehouseId, Number(quantity)],
        ] as const
      ).map(([warehouse, amount]) =>
        move(trade(), 'transfer', productId, amount, body.date, null, warehouse, body.note),
      ),
    );
    return HttpResponse.json({ items }, { status: 201 });
  }),

  http.get(`${API}/warehouses`, () => HttpResponse.json({ items: trade().warehouses })),
  http.post<never, WarehouseInput>(`${API}/warehouses`, async ({ request }) => {
    const body = await request.json();
    return (
      warehouseError(body) ??
      trade().versions.respond(saveWarehouse(body, crypto.randomUUID()), 201)
    );
  }),
  http.get(`${API}/warehouses/:id`, ({ params }) => {
    const warehouse = trade().warehouses.find(({ id }) => id === params['id']);
    return warehouse ? trade().versions.respond(warehouse) : notFound();
  }),
  http.put<{ id: string }, WarehouseInput>(`${API}/warehouses/:id`, async ({ params, request }) => {
    const { versions } = trade();
    if (versions.isStale(request, params.id)) {
      return stale();
    }
    const body = await request.json();
    const error = warehouseError(body, params.id);
    if (error) {
      return error;
    }
    versions.bump(params.id);
    return versions.respond(saveWarehouse(body, params.id));
  }),
];
