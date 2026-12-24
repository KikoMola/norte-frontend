import { Routes } from '@angular/router';

import { requirePermission } from '../../core/auth/guards';
import { provideFeatureTranslations } from '../../core/i18n/i18n';

/** Inventario (hito 7). Sus textos se cargan con la ruta: public/i18n/inventory/. */
export const INVENTORY_ROUTES: Routes = [
  {
    path: '',
    providers: [provideFeatureTranslations('inventory')],
    children: [
      {
        path: '',
        title: 'titles.stock',
        loadComponent: () => import('./stock-page').then((m) => m.StockPage),
      },
      {
        path: 'productos/:productId',
        title: 'titles.stock',
        loadComponent: () => import('./product-stock-page').then((m) => m.ProductStockPage),
      },
      {
        path: 'recuento',
        canMatch: [requirePermission('inventory:edit')],
        data: { mode: 'adjustment' },
        title: 'titles.stockAdjustment',
        loadComponent: () => import('./stock-form-page').then((m) => m.StockFormPage),
      },
      {
        path: 'traspaso',
        canMatch: [requirePermission('inventory:edit')],
        data: { mode: 'transfer' },
        title: 'titles.stockTransfer',
        loadComponent: () => import('./stock-form-page').then((m) => m.StockFormPage),
      },
      {
        path: 'movimientos',
        title: 'titles.stockMovements',
        loadComponent: () => import('./movements-page').then((m) => m.MovementsPage),
      },
      {
        path: 'almacenes',
        title: 'titles.warehouses',
        loadComponent: () => import('./warehouse-list-page').then((m) => m.WarehouseListPage),
      },
    ],
  },
];
