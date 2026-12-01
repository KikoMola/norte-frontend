/**
 * Punto de entrada de la capa api. Reexporta el cliente generado por orval (src/app/api/generated, no versionado).
 * Los mocks MSW se exportan aparte en ./mocks para que nunca entren en el bundle de producción.
 */
export * from './generated/endpoints/activities/activities.service';
export * from './generated/endpoints/companies/companies.service';
export * from './generated/endpoints/invoices/invoices.service';
export * from './generated/endpoints/opportunities/opportunities.service';
export * from './generated/endpoints/session/session.service';
export * from './generated/endpoints/payment-methods/payment-methods.service';
export * from './generated/endpoints/products/products.service';
export * from './generated/endpoints/search/search.service';
export * from './generated/endpoints/settings/settings.service';
export * from './generated/endpoints/taxes/taxes.service';
export * from './generated/endpoints/users/users.service';
export * from './generated/model';
