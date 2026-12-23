import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import type { DocumentDue, InvoicePayment, InvoiceTotals } from '../../api';
import { Button } from '../../ui/button/button';
import { Icon } from '../../ui/icon/icon';
import { Menu, MenuItem, MenuTrigger } from '../../ui/menu/menu';
import { Panel } from '../../ui/panel/panel';
import { injectFormatter } from '../i18n/formatter';

/**
 * Cómo va el cobro o el pago de una factura: lo pendiente en grande, los vencimientos y los cobros o pagos, que se
 * pueden deshacer.
 */
@Component({
  selector: 'app-settlement',
  imports: [Button, Icon, Menu, MenuItem, MenuTrigger, Panel, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-w-0 flex-col gap-10' },
  template: `
    @let texts = 'documents.settlement.' + direction();
    <app-panel [heading]="texts + '.heading' | translate">
      <p class="text-small text-text-2">{{ 'documents.settlement.outstanding' | translate }}</p>
      <p class="num wide text-figure font-semibold" [class.text-err]="overdue()">
        {{ format.money(totals().outstanding) }}
      </p>
      <!-- La barra repite lo que dice el texto de debajo. -->
      <div class="mt-3 h-1.5 overflow-hidden bg-surface-3" aria-hidden="true">
        <div class="h-full bg-ok" [style.width.%]="settled()"></div>
      </div>
      <p class="num mt-2 text-small text-text-2">
        {{
          texts + '.settledOf'
            | translate: { paid: format.money(totals().paid), total: format.money(totals().total) }
        }}
      </p>
      @if (dues().length) {
        <ul class="num mt-4 flex flex-col gap-1.5">
          @for (due of dues(); track due.date) {
            <li class="flex items-baseline justify-between gap-4">
              <span>{{
                'documents.settlement.dueOn' | translate: { date: format.date(due.date) }
              }}</span>
              <span>{{ format.money(due.amount) }}</span>
            </li>
          }
        </ul>
      }
    </app-panel>

    <app-panel [heading]="texts + '.payments' | translate">
      @if (payments().length) {
        <ul class="flex flex-col divide-y divide-border">
          @for (payment of payments(); track payment.id) {
            <li class="flex items-center gap-3 py-2 first:pt-0">
              <span class="flex min-w-0 flex-1 flex-col">
                <span class="num">{{ format.date(payment.paidOn) }}</span>
                @if (payment.note) {
                  <span class="text-small wrap-anywhere text-text-2">{{ payment.note }}</span>
                }
              </span>
              <span class="num font-semibold">{{ format.money(payment.amount) }}</span>
              @if (removable()) {
                <button
                  appButton
                  type="button"
                  variant="ghost"
                  size="sm"
                  iconOnly
                  class="-mr-2"
                  [appMenuTrigger]="paymentMenu"
                  [attr.aria-label]="
                    texts + '.actions' | translate: { amount: format.money(payment.amount) }
                  "
                >
                  <app-icon name="lucideEllipsis" />
                </button>
                <ng-template #paymentMenu>
                  <app-menu>
                    <button appMenuItem type="button" (click)="remove.emit(payment)">
                      <app-icon name="lucideTrash2" />{{ texts + '.remove' | translate }}
                    </button>
                  </app-menu>
                </ng-template>
              }
            </li>
          }
        </ul>
      } @else {
        <p class="text-text-2">{{ texts + '.none' | translate }}</p>
      }
    </app-panel>
  `,
})
export class Settlement {
  protected readonly format = injectFormatter();

  /** Entra dinero (cobros) o sale (pagos): cambia los textos. */
  readonly direction = input.required<'receivable' | 'payable'>();
  readonly totals = input.required<InvoiceTotals>();
  readonly dues = input<readonly DocumentDue[]>([]);
  readonly payments = input<readonly InvoicePayment[]>([]);
  readonly overdue = input(false);
  /** Si quien mira puede deshacer un cobro o un pago. */
  readonly removable = input(false);
  readonly remove = output<InvoicePayment>();

  /** Parte cobrada o pagada, de 0 a 100, para la barra. Solo se pinta: los importes los calcula el servidor. */
  protected readonly settled = computed(() => {
    const { total, paid } = this.totals();
    return Number(total.amount) > 0
      ? Math.min(100, (Number(paid.amount) / Number(total.amount)) * 100)
      : 0;
  });
}
