import { Routes } from '@angular/router';

import { requireModule, requirePermission } from '../../core/auth/guards';
import { provideFeatureTranslations } from '../../core/i18n/i18n';

/** Empresas (módulo parties del backend). Sus textos se cargan con la ruta: public/i18n/companies/. */
export const COMPANIES_ROUTES: Routes = [
  {
    path: '',
    providers: [provideFeatureTranslations('companies')],
    children: [
      {
        path: '',
        title: 'titles.companies',
        loadComponent: () => import('./company-list-page').then((m) => m.CompanyListPage),
      },
      {
        path: 'nueva',
        canMatch: [requirePermission('company:edit')],
        title: 'titles.newCompany',
        loadComponent: () => import('./company-form-page').then((m) => m.CompanyFormPage),
      },
      {
        path: ':companyId/editar',
        canMatch: [requirePermission('company:edit')],
        title: 'titles.companies',
        loadComponent: () => import('./company-form-page').then((m) => m.CompanyFormPage),
      },
      {
        path: ':companyId/contactos/nuevo',
        canMatch: [requirePermission('company:edit')],
        title: 'titles.companies',
        loadComponent: () => import('./contact-form-page').then((m) => m.ContactFormPage),
      },
      {
        path: ':companyId/contactos/:contactId',
        canMatch: [requirePermission('company:edit')],
        title: 'titles.companies',
        loadComponent: () => import('./contact-form-page').then((m) => m.ContactFormPage),
      },
      {
        // Ficha con sus pestañas (paso 1.10).
        path: ':companyId',
        title: 'titles.companies',
        loadComponent: () => import('./company-detail-page').then((m) => m.CompanyDetailPage),
        children: [
          {
            path: '',
            loadComponent: () => import('./company-summary-tab').then((m) => m.CompanySummaryTab),
          },
          {
            path: 'contactos',
            loadComponent: () => import('./company-contacts-tab').then((m) => m.CompanyContactsTab),
          },
          {
            // Paso 2.6: sus oportunidades, con los textos del CRM.
            path: 'oportunidades',
            canMatch: [requireModule('crm'), requirePermission('opportunity:read')],
            providers: [provideFeatureTranslations('opportunities')],
            loadComponent: () =>
              import('./company-opportunities-tab').then((m) => m.CompanyOpportunitiesTab),
          },
          {
            path: 'historial',
            loadComponent: () => import('./company-history-tab').then((m) => m.CompanyHistoryTab),
          },
        ],
      },
    ],
  },
];
