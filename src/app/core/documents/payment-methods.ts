import { type Signal, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslateService } from '@ngx-translate/core';
import { catchError, map, of } from 'rxjs';

import { PaymentMethodsService } from '../../api';
import type { SelectOption } from '../../ui/select/select';

/** Formas de pago para un app-select, con una primera opción vacía cuyo texto es la clave `emptyKey`. */
export function injectPaymentMethodOptions(emptyKey: string): Signal<SelectOption<string>[]> {
  const translate = inject(TranslateService);
  const empty = toSignal(translate.stream(emptyKey) as ReturnType<typeof translate.get>);
  const methods = toSignal(
    inject(PaymentMethodsService)
      .listPaymentMethods()
      .pipe(
        map((list) => list.items),
        catchError(() => of([])),
      ),
    { initialValue: [] },
  );
  return computed(() => [
    { value: '', label: (empty() as string | undefined) ?? '' },
    ...methods().map((method) => ({ value: method.id, label: method.name })),
  ]);
}
