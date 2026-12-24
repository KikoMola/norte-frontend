import { Routes } from '@angular/router';

import { requirePermission } from '../../core/auth/guards';
import { provideFeatureTranslations } from '../../core/i18n/i18n';

/** Contabilidad (hito 5). Sus textos se cargan con la ruta: public/i18n/accounting/. */
export const ACCOUNTING_ROUTES: Routes = [
  {
    path: '',
    providers: [provideFeatureTranslations('accounting')],
    children: [
      {
        path: '',
        title: 'titles.journal',
        loadComponent: () => import('./journal-page').then((m) => m.JournalPage),
      },
      {
        path: 'asientos/nuevo',
        canMatch: [requirePermission('accounting:edit')],
        title: 'titles.newJournalEntry',
        loadComponent: () =>
          import('./journal-entry-form-page').then((m) => m.JournalEntryFormPage),
      },
      {
        path: 'asientos/:entryId',
        title: 'titles.journal',
        loadComponent: () => import('./journal-entry-page').then((m) => m.JournalEntryPage),
      },
      {
        path: 'cuentas',
        title: 'titles.accounts',
        loadComponent: () => import('./account-list-page').then((m) => m.AccountListPage),
      },
      {
        path: 'cuentas/:accountId',
        title: 'titles.ledger',
        loadComponent: () => import('./ledger-page').then((m) => m.LedgerPage),
      },
      {
        path: 'sumas-y-saldos',
        title: 'titles.trialBalance',
        loadComponent: () => import('./trial-balance-page').then((m) => m.TrialBalancePage),
      },
      {
        path: 'ejercicios',
        title: 'titles.fiscalYears',
        loadComponent: () => import('./fiscal-years-page').then((m) => m.FiscalYearsPage),
      },
    ],
  },
];
