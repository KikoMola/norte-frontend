import { Routes } from '@angular/router';

import { requirePermission } from '../../core/auth/guards';
import { provideFeatureTranslations } from '../../core/i18n/i18n';

/** Ciclo de compras (hito 4). Los textos de las tres secciones se cargan con la ruta: public/i18n/purchasing/. */
export const PURCHASE_ORDERS_ROUTES: Routes = [
  {
    path: '',
    providers: [provideFeatureTranslations('purchasing')],
    title: 'titles.purchaseOrders',
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./purchase-order-list-page').then((m) => m.PurchaseOrderListPage),
      },
      {
        path: 'nuevo',
        canMatch: [requirePermission('purchase-order:edit')],
        title: 'titles.newPurchaseOrder',
        loadComponent: () =>
          import('./purchase-order-editor-page').then((m) => m.PurchaseOrderEditorPage),
      },
      {
        path: ':purchaseOrderId/editar',
        canMatch: [requirePermission('purchase-order:edit')],
        loadComponent: () =>
          import('./purchase-order-editor-page').then((m) => m.PurchaseOrderEditorPage),
      },
      {
        path: ':purchaseOrderId',
        loadComponent: () => import('./purchase-order-page').then((m) => m.PurchaseOrderPage),
      },
    ],
  },
];

export const GOODS_RECEIPTS_ROUTES: Routes = [
  {
    path: '',
    providers: [provideFeatureTranslations('purchasing')],
    title: 'titles.goodsReceipts',
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./goods-receipt-list-page').then((m) => m.GoodsReceiptListPage),
      },
      {
        path: ':goodsReceiptId',
        loadComponent: () => import('./goods-receipt-page').then((m) => m.GoodsReceiptPage),
      },
    ],
  },
];

export const SUPPLIER_INVOICES_ROUTES: Routes = [
  {
    path: '',
    providers: [provideFeatureTranslations('purchasing')],
    title: 'titles.supplierInvoices',
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./supplier-invoice-list-page').then((m) => m.SupplierInvoiceListPage),
      },
      {
        path: 'nueva',
        canMatch: [requirePermission('supplier-invoice:edit')],
        title: 'titles.newSupplierInvoice',
        loadComponent: () =>
          import('./supplier-invoice-editor-page').then((m) => m.SupplierInvoiceEditorPage),
      },
      {
        path: ':supplierInvoiceId/editar',
        canMatch: [requirePermission('supplier-invoice:edit')],
        loadComponent: () =>
          import('./supplier-invoice-editor-page').then((m) => m.SupplierInvoiceEditorPage),
      },
      {
        path: ':supplierInvoiceId',
        loadComponent: () => import('./supplier-invoice-page').then((m) => m.SupplierInvoicePage),
      },
    ],
  },
];
