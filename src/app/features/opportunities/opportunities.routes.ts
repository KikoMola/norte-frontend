import { Routes } from '@angular/router';

import { requirePermission } from '../../core/auth/guards';
import { provideFeatureTranslations } from '../../core/i18n/i18n';

/** Oportunidades (paso 2.6). Sus textos se cargan con la ruta: public/i18n/opportunities/. */
export const OPPORTUNITIES_ROUTES: Routes = [
  {
    path: '',
    providers: [provideFeatureTranslations('opportunities')],
    children: [
      {
        // Embudo o tabla según ?vista=tabla.
        path: '',
        title: 'titles.opportunities',
        loadComponent: () => import('./opportunities-page').then((m) => m.OpportunitiesPage),
      },
      {
        path: 'nueva',
        canMatch: [requirePermission('opportunity:edit')],
        title: 'titles.newOpportunity',
        loadComponent: () => import('./opportunity-form-page').then((m) => m.OpportunityFormPage),
      },
      {
        path: ':opportunityId/editar',
        canMatch: [requirePermission('opportunity:edit')],
        title: 'titles.opportunities',
        loadComponent: () => import('./opportunity-form-page').then((m) => m.OpportunityFormPage),
      },
      {
        path: ':opportunityId',
        title: 'titles.opportunities',
        loadComponent: () => import('./opportunity-page').then((m) => m.OpportunityPage),
      },
    ],
  },
];
