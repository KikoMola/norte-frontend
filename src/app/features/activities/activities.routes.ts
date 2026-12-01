import { Routes } from '@angular/router';

import { requirePermission } from '../../core/auth/guards';
import { provideFeatureTranslations } from '../../core/i18n/i18n';

/** Actividades (paso 2.7). Sus textos se cargan con la ruta: public/i18n/activities/. */
export const ACTIVITIES_ROUTES: Routes = [
  {
    path: '',
    providers: [provideFeatureTranslations('activities')],
    children: [
      {
        // Lista o agenda según ?vista=agenda.
        path: '',
        title: 'titles.activities',
        loadComponent: () => import('./activities-page').then((m) => m.ActivitiesPage),
      },
      {
        // ?empresa=<id>&oportunidad=<id>: desde la ficha de una empresa o de una oportunidad.
        path: 'nueva',
        canMatch: [requirePermission('activity:edit')],
        title: 'titles.newActivity',
        loadComponent: () => import('./activity-form-page').then((m) => m.ActivityFormPage),
      },
      {
        path: ':activityId',
        title: 'titles.activities',
        loadComponent: () => import('./activity-form-page').then((m) => m.ActivityFormPage),
      },
    ],
  },
];
