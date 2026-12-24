import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import type { JournalEntry } from '../../api';
import { injectFormatter } from '../../core/i18n/formatter';

/** Los apuntes de un asiento, con su suma: en el debe a la izquierda y en el haber a la derecha. */
@Component({
  selector: 'app-entry-lines',
  imports: [RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block overflow-x-auto' },
  template: `
    <table class="w-full border-collapse">
      <caption class="sr-only">
        {{
          'accounting.entry.lines' | translate
        }}
      </caption>
      <thead>
        <tr class="border-b border-text text-small text-text-2">
          <th scope="col" class="py-2.5 pr-3 text-left font-medium">
            {{ 'accounting.entry.account' | translate }}
          </th>
          <th scope="col" class="px-3 py-2.5 text-right font-medium">
            {{ 'accounting.entry.debit' | translate }}
          </th>
          <th scope="col" class="py-2.5 pl-3 text-right font-medium">
            {{ 'accounting.entry.credit' | translate }}
          </th>
        </tr>
      </thead>
      <tbody>
        @for (line of entry().lines; track $index) {
          <tr class="border-b border-border">
            <td class="py-3 pr-3">
              <a
                class="no-underline hover:underline"
                [routerLink]="['/contabilidad/cuentas', line.account.id]"
              >
                <span class="num font-semibold">{{ line.account.code }}</span>
                {{ line.account.name }}
              </a>
            </td>
            <td class="num px-3 py-3 text-right whitespace-nowrap">
              {{ +line.debit.amount ? format.money(line.debit) : '' }}
            </td>
            <td class="num py-3 pl-3 text-right whitespace-nowrap">
              {{ +line.credit.amount ? format.money(line.credit) : '' }}
            </td>
          </tr>
        }
      </tbody>
      <tfoot>
        <tr class="font-semibold">
          <th scope="row" class="py-3 pr-3 text-left">{{ 'accounting.entry.sum' | translate }}</th>
          <td class="num px-3 py-3 text-right whitespace-nowrap">{{ total() }}</td>
          <td class="num py-3 pl-3 text-right whitespace-nowrap">{{ total() }}</td>
        </tr>
      </tfoot>
    </table>
  `,
})
export class EntryLines {
  readonly entry = input.required<JournalEntry>();
  protected readonly format = injectFormatter();
  protected readonly total = computed(() => this.format.money(this.entry().total));
}
