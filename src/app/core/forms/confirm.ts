import { Injector, inject } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { type Observable, filter, map } from 'rxjs';

import { ConfirmDialog, type Confirmation } from '../../ui/dialog/confirm-dialog';
import { Dialogs } from '../../ui/dialog/dialog';

/**
 * Pregunta antes de una acción que no se deshace con un clic. Los textos salen de la clave de la acción: `clave` (el
 * verbo del botón), `claveTitle` y `claveBody`. Solo emite si se acepta.
 *
 *   private readonly confirm = injectConfirm();
 *   this.confirm('sales.orders.cancel', { number }).subscribe(() => …);
 */
export function injectConfirm(): (
  key: string,
  params?: object,
  options?: { danger?: boolean },
) => Observable<true> {
  const dialogs = inject(Dialogs);
  const translate = inject(TranslateService);
  const injector = inject(Injector);
  return (key, params, { danger = true } = {}) =>
    dialogs
      .open<Confirmation, boolean>(
        ConfirmDialog,
        {
          heading: translate.instant(`${key}Title`, params) as string,
          body: translate.instant(`${key}Body`, params) as string,
          action: translate.instant(key, params) as string,
          danger,
        },
        injector,
      )
      .pipe(
        filter((accepted) => !!accepted),
        map(() => true as const),
      );
}
