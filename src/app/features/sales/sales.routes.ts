import { Routes } from '@angular/router';

import { requirePermission } from '../../core/auth/guards';
import { provideFeatureTranslations } from '../../core/i18n/i18n';

/** Ciclo de ventas (hito 3). Los textos de las tres secciones se cargan con la ruta: public/i18n/sales/. */
export const QUOTES_ROUTES: Routes = [
  {
    path: '',
    providers: [provideFeatureTranslations('sales')],
    title: 'titles.quotes',
    children: [
      {
        path: '',
        loadComponent: () => import('./quote-list-page').then((m) => m.QuoteListPage),
      },
      {
        path: 'nuevo',
        canMatch: [requirePermission('quote:edit')],
        title: 'titles.newQuote',
        loadComponent: () => import('./quote-editor-page').then((m) => m.QuoteEditorPage),
      },
      {
        path: ':quoteId/editar',
        canMatch: [requirePermission('quote:edit')],
        loadComponent: () => import('./quote-editor-page').then((m) => m.QuoteEditorPage),
      },
      {
        path: ':quoteId',
        loadComponent: () => import('./quote-page').then((m) => m.QuotePage),
      },
    ],
  },
];

export const SALES_ORDERS_ROUTES: Routes = [
  {
    path: '',
    providers: [provideFeatureTranslations('sales')],
    title: 'titles.salesOrders',
    children: [
      {
        path: '',
        loadComponent: () => import('./sales-order-list-page').then((m) => m.SalesOrderListPage),
      },
      {
        path: 'nuevo',
        canMatch: [requirePermission('sales-order:edit')],
        title: 'titles.newSalesOrder',
        loadComponent: () =>
          import('./sales-order-editor-page').then((m) => m.SalesOrderEditorPage),
      },
      {
        path: ':salesOrderId/editar',
        canMatch: [requirePermission('sales-order:edit')],
        loadComponent: () =>
          import('./sales-order-editor-page').then((m) => m.SalesOrderEditorPage),
      },
      {
        path: ':salesOrderId',
        loadComponent: () => import('./sales-order-page').then((m) => m.SalesOrderPage),
      },
    ],
  },
];

export const DELIVERY_NOTES_ROUTES: Routes = [
  {
    path: '',
    providers: [provideFeatureTranslations('sales')],
    title: 'titles.deliveryNotes',
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./delivery-note-list-page').then((m) => m.DeliveryNoteListPage),
      },
      {
        path: ':deliveryNoteId',
        loadComponent: () => import('./delivery-note-page').then((m) => m.DeliveryNotePage),
      },
    ],
  },
];
