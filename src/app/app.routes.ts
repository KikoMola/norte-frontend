import { Routes } from '@angular/router';

import { requireModule, requirePermission } from './core/auth/guards';

/** Rutas en español (son parte de la interfaz); cada feature se carga de forma diferida con sus traducciones. */
export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'titles.home',
    loadComponent: () => import('./features/home/home-page').then((m) => m.HomePage),
  },
  {
    path: 'empresas',
    canMatch: [requirePermission('company:read')],
    loadChildren: () =>
      import('./features/companies/companies.routes').then((m) => m.COMPANIES_ROUTES),
  },
  {
    path: 'oportunidades',
    canMatch: [requireModule('crm'), requirePermission('opportunity:read')],
    loadChildren: () =>
      import('./features/opportunities/opportunities.routes').then((m) => m.OPPORTUNITIES_ROUTES),
  },
  {
    path: 'actividades',
    canMatch: [requireModule('crm'), requirePermission('activity:read')],
    loadChildren: () =>
      import('./features/activities/activities.routes').then((m) => m.ACTIVITIES_ROUTES),
  },
  {
    path: 'presupuestos',
    canMatch: [requireModule('sales'), requirePermission('quote:read')],
    loadChildren: () => import('./features/sales/sales.routes').then((m) => m.QUOTES_ROUTES),
  },
  {
    path: 'pedidos',
    canMatch: [requireModule('sales'), requirePermission('sales-order:read')],
    loadChildren: () => import('./features/sales/sales.routes').then((m) => m.SALES_ORDERS_ROUTES),
  },
  {
    path: 'albaranes',
    canMatch: [requireModule('sales'), requirePermission('sales-order:read')],
    loadChildren: () =>
      import('./features/sales/sales.routes').then((m) => m.DELIVERY_NOTES_ROUTES),
  },
  {
    path: 'pedidos-a-proveedor',
    canMatch: [requireModule('purchasing'), requirePermission('purchase-order:read')],
    loadChildren: () =>
      import('./features/purchasing/purchasing.routes').then((m) => m.PURCHASE_ORDERS_ROUTES),
  },
  {
    path: 'recepciones',
    canMatch: [requireModule('purchasing'), requirePermission('purchase-order:read')],
    loadChildren: () =>
      import('./features/purchasing/purchasing.routes').then((m) => m.GOODS_RECEIPTS_ROUTES),
  },
  {
    path: 'facturas-recibidas',
    canMatch: [requireModule('purchasing'), requirePermission('supplier-invoice:read')],
    loadChildren: () =>
      import('./features/purchasing/purchasing.routes').then((m) => m.SUPPLIER_INVOICES_ROUTES),
  },
  {
    path: 'productos',
    canMatch: [requirePermission('product:read')],
    loadChildren: () =>
      import('./features/products/products.routes').then((m) => m.PRODUCTS_ROUTES),
  },
  {
    path: 'facturas',
    canMatch: [requireModule('invoicing'), requirePermission('invoice:read')],
    loadChildren: () =>
      import('./features/invoices/invoices.routes').then((m) => m.INVOICES_ROUTES),
  },
  {
    path: 'inventario',
    canMatch: [requireModule('inventory'), requirePermission('inventory:read')],
    loadChildren: () =>
      import('./features/inventory/inventory.routes').then((m) => m.INVENTORY_ROUTES),
  },
  {
    path: 'tesoreria',
    canMatch: [requireModule('treasury'), requirePermission('treasury:read')],
    loadChildren: () =>
      import('./features/treasury/treasury.routes').then((m) => m.TREASURY_ROUTES),
  },
  {
    path: 'contabilidad',
    canMatch: [requireModule('accounting'), requirePermission('accounting:read')],
    loadChildren: () =>
      import('./features/accounting/accounting.routes').then((m) => m.ACCOUNTING_ROUTES),
  },
  {
    path: 'ajustes',
    canMatch: [requirePermission('settings:read')],
    loadChildren: () =>
      import('./features/settings/settings.routes').then((m) => m.SETTINGS_ROUTES),
  },
  { path: '**', redirectTo: '' },
];
