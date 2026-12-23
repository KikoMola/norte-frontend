/**
 * Punto de entrada de la capa api. Reexporta el cliente generado por orval (src/app/api/generated, no versionado).
 * Los mocks MSW se exportan aparte en ./mocks para que nunca entren en el bundle de producción.
 */
export * from './generated/endpoints/accounts/accounts.service';
export * from './generated/endpoints/activities/activities.service';
export * from './generated/endpoints/bank-accounts/bank-accounts.service';
export * from './generated/endpoints/companies/companies.service';
export * from './generated/endpoints/delivery-notes/delivery-notes.service';
export * from './generated/endpoints/direct-debits/direct-debits.service';
export * from './generated/endpoints/due-items/due-items.service';
export * from './generated/endpoints/fiscal-years/fiscal-years.service';
export * from './generated/endpoints/goods-receipts/goods-receipts.service';
export * from './generated/endpoints/invoices/invoices.service';
export * from './generated/endpoints/journal-entries/journal-entries.service';
export * from './generated/endpoints/opportunities/opportunities.service';
export * from './generated/endpoints/payment-methods/payment-methods.service';
export * from './generated/endpoints/price-lists/price-lists.service';
export * from './generated/endpoints/products/products.service';
export * from './generated/endpoints/purchase-orders/purchase-orders.service';
export * from './generated/endpoints/quotes/quotes.service';
export * from './generated/endpoints/sales-orders/sales-orders.service';
export * from './generated/endpoints/search/search.service';
export * from './generated/endpoints/session/session.service';
export * from './generated/endpoints/settings/settings.service';
export * from './generated/endpoints/stock/stock.service';
export * from './generated/endpoints/supplier-invoices/supplier-invoices.service';
export * from './generated/endpoints/taxes/taxes.service';
export * from './generated/endpoints/users/users.service';
export * from './generated/endpoints/warehouses/warehouses.service';
export * from './generated/model';
