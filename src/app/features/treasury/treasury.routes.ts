import { Routes } from '@angular/router';

import { requirePermission } from '../../core/auth/guards';
import { provideFeatureTranslations } from '../../core/i18n/i18n';

/** Tesorería (hito 5). Sus textos se cargan con la ruta: public/i18n/treasury/. */
export const TREASURY_ROUTES: Routes = [
  {
    path: '',
    providers: [provideFeatureTranslations('treasury')],
    children: [
      {
        path: '',
        title: 'titles.treasury',
        loadComponent: () => import('./forecast-page').then((m) => m.ForecastPage),
      },
      {
        path: 'vencimientos',
        title: 'titles.dueItems',
        loadComponent: () => import('./due-item-list-page').then((m) => m.DueItemListPage),
      },
      {
        path: 'bancos',
        title: 'titles.bankAccounts',
        loadComponent: () => import('./bank-account-list-page').then((m) => m.BankAccountListPage),
      },
      {
        path: 'bancos/nueva',
        canMatch: [requirePermission('treasury:edit')],
        title: 'titles.bankAccounts',
        loadComponent: () => import('./bank-account-form-page').then((m) => m.BankAccountFormPage),
      },
      {
        path: 'bancos/:bankAccountId/editar',
        canMatch: [requirePermission('treasury:edit')],
        title: 'titles.bankAccounts',
        loadComponent: () => import('./bank-account-form-page').then((m) => m.BankAccountFormPage),
      },
      {
        path: 'bancos/:bankAccountId',
        title: 'titles.bankAccounts',
        loadComponent: () => import('./bank-account-page').then((m) => m.BankAccountPage),
      },
      {
        path: 'remesas',
        title: 'titles.batches',
        loadComponent: () => import('./batch-list-page').then((m) => m.BatchListPage),
      },
      {
        path: 'remesas/nueva',
        canMatch: [requirePermission('treasury:edit')],
        title: 'titles.batches',
        loadComponent: () => import('./batch-form-page').then((m) => m.BatchFormPage),
      },
      {
        path: 'remesas/:batchId',
        title: 'titles.batches',
        loadComponent: () => import('./batch-page').then((m) => m.BatchPage),
      },
      {
        path: 'mandatos',
        title: 'titles.mandates',
        loadComponent: () => import('./mandate-list-page').then((m) => m.MandateListPage),
      },
    ],
  },
];
