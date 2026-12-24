import { inject } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';

import type { ProductUnit, StockMovement } from '../../api';
import { injectFormatter } from '../../core/i18n/formatter';

/** «120 ud.», «12,5 kg»; con `signed`, «+120 ud.» para lo que entra. */
export function injectQuantity(): (
  quantity: string,
  unit: ProductUnit,
  signed?: boolean,
) => string {
  const format = injectFormatter();
  const translate = inject(TranslateService);
  return (quantity, unit, signed = false) =>
    `${signed && Number(quantity) > 0 ? '+' : ''}${format.number(quantity)} ${
      translate.instant(`documents.units.${unit}`) as string
    }`;
}

/** Ruta del documento que movió la mercancía, si lo hay. */
export function documentRoute(movement: Pick<StockMovement, 'kind' | 'document'>): string[] | null {
  const { kind, document } = movement;
  if (!document || (kind !== 'receipt' && kind !== 'delivery')) {
    return null;
  }
  return [kind === 'receipt' ? '/recepciones' : '/albaranes', document.id];
}
