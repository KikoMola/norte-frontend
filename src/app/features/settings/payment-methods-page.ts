import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { map } from 'rxjs';

import { PaymentMethodsService, type PaymentMethod } from '../../api';
import { Can } from '../../core/auth/can';
import { I18n } from '../../core/i18n/i18n';
import { Badge } from '../../ui/badge/badge';
import { Button } from '../../ui/button/button';
import {
  DataTable,
  DataTableCell,
  type DataTableColumn,
  type DataTableStatus,
} from '../../ui/data-table/data-table';
import { Icon } from '../../ui/icon/icon';
import { Panel } from '../../ui/panel/panel';

/**
 * Resumen legible de los vencimientos: «Al contado», «A 30 días», «A 30 y 60 días (50 % y 50 %)». Lo usan también el
 * formulario de empresa y, más adelante, la factura.
 */
export function describeInstallments(
  method: PaymentMethod,
  translate: TranslateService,
  language: string,
): string {
  const days = method.installments.map((installment) => installment.days);
  if (days.length === 1 && days[0] === 0) {
    return translate.instant('settings.paymentMethods.cash') as string;
  }
  const list = new Intl.ListFormat(language, {
    type: 'conjunction',
  }).format(days.map(String));
  return translate.instant('settings.paymentMethods.inDays', { days: list }) as string;
}

/** Formas de pago (paso 1.12): cómo se cobra y en qué vencimientos. Una es la que se propone por defecto. */
@Component({
  selector: 'app-payment-methods-page',
  imports: [Badge, Button, Can, DataTable, DataTableCell, Icon, Panel, RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-6' },
  template: `
    <header class="flex flex-wrap items-start justify-between gap-4">
      <div class="flex max-w-[620px] flex-col gap-1">
        <h2 class="text-h2">{{ 'settings.paymentMethods.title' | translate }}</h2>
        <p class="text-text-2">{{ 'settings.paymentMethods.help' | translate }}</p>
      </div>
      <a *appCan="'settings:edit'" appButton variant="primary" routerLink="nueva">
        <app-icon name="lucidePlus" />{{ 'settings.paymentMethods.new' | translate }}
      </a>
    </header>

    <app-panel flush>
      <app-data-table
        [columns]="columns()"
        [rows]="methods.value() ?? []"
        [rowId]="rowId"
        [status]="status()"
        [paginated]="false"
        [caption]="'settings.paymentMethods.title' | translate"
        emptyIcon="lucideSearch"
        [emptyTitle]="'settings.paymentMethods.empty' | translate"
        (retry)="methods.reload()"
      >
        <ng-template appCell="name" let-row>
          <span class="flex flex-wrap items-center gap-2">
            <a [routerLink]="row.id">{{ row.name }}</a>
            @if (row.isDefault) {
              <app-badge tone="info" [dot]="false">{{
                'settings.paymentMethods.default' | translate
              }}</app-badge>
            }
          </span>
        </ng-template>
      </app-data-table>
    </app-panel>
  `,
})
export class PaymentMethodsPage {
  private readonly api = inject(PaymentMethodsService);
  private readonly translate = inject(TranslateService);
  private readonly i18n = inject(I18n);
  /** Emite cuando llegan las traducciones de Ajustes (se cargan con la ruta) y en cada cambio de idioma. */
  private readonly language = toSignal(this.translate.stream('settings.title'));

  protected readonly methods = rxResource({
    stream: () => this.api.listPaymentMethods().pipe(map((list) => list.items)),
  });

  protected readonly status = computed<DataTableStatus>(() =>
    this.methods.isLoading() ? 'loading' : this.methods.error() ? 'error' : 'ready',
  );

  protected readonly rowId = (method: PaymentMethod) => method.id;

  protected readonly columns = computed<DataTableColumn<PaymentMethod>[]>(() => {
    this.language();
    return [
      { id: 'name', header: 'settings.paymentMethods.columns.name', value: (m) => m.name },
      {
        id: 'means',
        header: 'settings.paymentMethods.columns.means',
        value: (m) => this.translate.instant(`settings.paymentMethods.means.${m.means}`) as string,
      },
      {
        id: 'installments',
        header: 'settings.paymentMethods.columns.installments',
        value: (m) => describeInstallments(m, this.translate, this.i18n.current()),
      },
    ];
  });
}
