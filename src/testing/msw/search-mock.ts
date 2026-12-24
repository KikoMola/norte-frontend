import { HttpResponse, http } from 'msw';

import type { DocumentHit, SearchHit } from '../../app/api';
import { db } from './db';
import { trade } from './trade-db';

const fold = (text: string | null | undefined) =>
  (text ?? '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

/** GET /search (paso 2.8) sobre la base de datos en memoria, con el mismo orden que el backend. */
export const searchHandlers = [
  http.get('/api/v1/search', ({ request }) => {
    const params = new URL(request.url).searchParams;
    const q = fold(params.get('q'));
    const limit = Number(params.get('limit') ?? 5);
    const has = (...texts: (string | null | undefined)[]) =>
      texts.some((text) => fold(text).includes(q));
    const documents = <T extends { id: string; number: string }>(
      kind: DocumentHit['kind'],
      list: T[],
      party: (document: T) => string,
    ): DocumentHit[] =>
      list
        .filter((document) => has(document.number, party(document)))
        .slice(0, limit)
        .map((document) => ({
          kind,
          id: document.id,
          title: document.number,
          detail: party(document),
        }));
    const { quotes, orders, purchaseOrders, supplierInvoices } = trade();
    const items: SearchHit[] = [
      ...db.companies
        .filter((company) => has(company.name, company.taxId))
        .slice(0, limit)
        .map((company) => ({
          kind: 'company' as const,
          id: company.id,
          title: company.name,
          detail: company.taxId,
        })),
      ...db.contacts
        .filter((contact) => has(`${contact.firstName} ${contact.lastName ?? ''}`, contact.email))
        .slice(0, limit)
        .map((contact) => ({
          kind: 'contact' as const,
          id: contact.id,
          title: [contact.firstName, contact.lastName].filter(Boolean).join(' '),
          detail: contact.email ?? null,
          companyId: contact.companyId,
        })),
      ...db.opportunities
        .filter((deal) => has(deal.title))
        .slice(0, limit)
        .map((deal) => ({
          kind: 'opportunity' as const,
          id: deal.id,
          title: deal.title,
          detail: db.companies.find((company) => company.id === deal.companyId)?.name ?? null,
        })),
      ...db.invoices
        .filter((invoice) => invoice.number && has(invoice.number, invoice.customer.name))
        .slice(0, limit)
        .map((invoice) => ({
          kind: 'invoice' as const,
          id: invoice.id,
          title: invoice.number!,
          detail: invoice.customer.name,
        })),
    ];
    const documentHits: DocumentHit[] = [
      ...documents('quote', quotes, (quote) => quote.customer.name),
      ...documents('sales_order', orders, (order) => order.customer.name),
      ...documents('purchase_order', purchaseOrders, (order) => order.supplier.name),
      ...documents('supplier_invoice', supplierInvoices, (invoice) => invoice.supplier.name),
    ];
    return HttpResponse.json({ items, documents: documentHits });
  }),
];
