import { Routes } from '@angular/router';

import { requirePermission } from '../../core/auth/guards';
import { provideFeatureTranslations } from '../../core/i18n/i18n';

/** Facturas (pasos 1.18 y 1.19). Sus textos se cargan con la ruta: public/i18n/invoices/. */
export const INVOICES_ROUTES: Routes = [
  {
    path: '',
    providers: [provideFeatureTranslations('invoices')],
    children: [
      {
        path: '',
        title: 'titles.invoices',
        loadComponent: () => import('./invoice-list-page').then((m) => m.InvoiceListPage),
      },
      {
        path: 'nueva',
        canMatch: [requirePermission('invoice:edit')],
        title: 'titles.newInvoice',
        loadComponent: () => import('./invoice-editor').then((m) => m.InvoiceEditor),
      },
      {
        // Un borrador abre el editor; una emitida, su vista con PDF, cobros y registro.
        path: ':invoiceId',
        title: 'titles.invoices',
        loadComponent: () => import('./invoice-page').then((m) => m.InvoicePage),
      },
    ],
  },
];
