import { Routes } from '@angular/router';

import { requireModule, requirePermission } from '../../core/auth/guards';
import { provideFeatureTranslations } from '../../core/i18n/i18n';

/** Ajustes del tenant (pasos 1.9 y 1.12). Sus textos se cargan con la ruta: public/i18n/settings/. */
export const SETTINGS_ROUTES: Routes = [
  {
    path: '',
    providers: [provideFeatureTranslations('settings')],
    loadComponent: () => import('./settings-layout').then((m) => m.SettingsLayout),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'empresa' },
      {
        path: 'empresa',
        title: 'titles.settings',
        loadComponent: () => import('./company-settings-page').then((m) => m.CompanySettingsPage),
      },
      {
        path: 'impuestos',
        title: 'titles.taxes',
        loadComponent: () => import('./tax-types-page').then((m) => m.TaxTypesPage),
      },
      {
        path: 'impuestos/nuevo',
        canMatch: [requirePermission('settings:edit')],
        title: 'titles.taxes',
        loadComponent: () => import('./tax-type-form-page').then((m) => m.TaxTypeFormPage),
      },
      {
        path: 'impuestos/:taxTypeId',
        title: 'titles.taxes',
        loadComponent: () => import('./tax-type-form-page').then((m) => m.TaxTypeFormPage),
      },
      {
        path: 'formas-de-pago',
        title: 'titles.paymentMethods',
        loadComponent: () => import('./payment-methods-page').then((m) => m.PaymentMethodsPage),
      },
      {
        path: 'formas-de-pago/nueva',
        canMatch: [requirePermission('settings:edit')],
        title: 'titles.paymentMethods',
        loadComponent: () =>
          import('./payment-method-form-page').then((m) => m.PaymentMethodFormPage),
      },
      {
        path: 'formas-de-pago/:paymentMethodId',
        title: 'titles.paymentMethods',
        loadComponent: () =>
          import('./payment-method-form-page').then((m) => m.PaymentMethodFormPage),
      },
      {
        path: 'embudo',
        canMatch: [requireModule('crm'), requirePermission('opportunity:read')],
        title: 'titles.opportunityStages',
        loadComponent: () =>
          import('./opportunity-stages-page').then((m) => m.OpportunityStagesPage),
      },
    ],
  },
];
