import { Routes } from '@angular/router';

import { requirePermission } from '../../core/auth/guards';
import { provideFeatureTranslations } from '../../core/i18n/i18n';

/** Catálogo: productos y servicios (paso 1.11), tarifas y familias (hito 3). Sus textos se cargan con la ruta: public/i18n/products/. */
export const PRODUCTS_ROUTES: Routes = [
  {
    path: '',
    providers: [provideFeatureTranslations('products')],
    children: [
      {
        path: '',
        title: 'titles.products',
        loadComponent: () => import('./product-list-page').then((m) => m.ProductListPage),
      },
      {
        path: 'nuevo',
        canMatch: [requirePermission('product:edit')],
        title: 'titles.newProduct',
        loadComponent: () => import('./product-form-page').then((m) => m.ProductFormPage),
      },
      {
        path: 'tarifas',
        title: 'titles.priceLists',
        loadComponent: () => import('./price-list-list-page').then((m) => m.PriceListListPage),
      },
      {
        path: 'tarifas/nueva',
        canMatch: [requirePermission('product:edit')],
        title: 'titles.newPriceList',
        loadComponent: () => import('./price-list-page').then((m) => m.PriceListPage),
      },
      {
        path: 'tarifas/:priceListId',
        title: 'titles.priceLists',
        loadComponent: () => import('./price-list-page').then((m) => m.PriceListPage),
      },
      {
        path: 'familias',
        title: 'titles.productFamilies',
        loadComponent: () => import('./product-families-page').then((m) => m.ProductFamiliesPage),
      },
      {
        path: ':productId',
        title: 'titles.products',
        loadComponent: () => import('./product-form-page').then((m) => m.ProductFormPage),
      },
    ],
  },
];
