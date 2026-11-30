import { Routes } from '@angular/router';

import { requirePermission } from '../../core/auth/guards';
import { provideFeatureTranslations } from '../../core/i18n/i18n';

/** Catálogo de productos y servicios (paso 1.11). Sus textos se cargan con la ruta: public/i18n/products/. */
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
        path: ':productId',
        title: 'titles.products',
        loadComponent: () => import('./product-form-page').then((m) => m.ProductFormPage),
      },
    ],
  },
];
