import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import type { DocumentTaxLine, DocumentTotals, Money, PartyRef, ProductUnit } from '../../api';
import { DescriptionList } from '../../ui/description-list/description-list';
import { Totals } from '../../ui/totals/totals';
import { injectFormatter } from '../i18n/formatter';
import { totalsRows } from './document-format';

/** Una línea del documento; las de los albaranes no llevan precio. */
export interface SheetLine {
  description: string;
  quantity: string;
  unit: ProductUnit;
  unitPrice?: Money;
  discount?: string | null;
  vatRate?: string;
  base?: Money;
}

/** Columna con lo que ya se ha servido o facturado de cada línea; `null` donde no aplica (un servicio no se entrega). */
export interface SheetProgress {
  /** Cabecera, ya traducida. */
  header: string;
  values: readonly (string | null)[];
}

const HEAD = 'px-3 py-2.5 text-right font-medium whitespace-nowrap';
const CELL = 'num px-3 py-3 text-right whitespace-nowrap';

/**
 * Un documento comercial con el mismo orden que su PDF: a quién, cuándo, qué y cuánto. Es la única caja de la pantalla.
 * Los datos propios de cada documento van dentro como `appDescription`, y los del cliente o proveedor en `[sheetParty]`.
 *
 *   <app-document-sheet [partyLabel]="…" [party]="quote.customer" [lines]="quote.lines" [taxes]="…" [totals]="…">
 *     <div appDescription [term]="…">…</div>
 *   </app-document-sheet>
 */
@Component({
  selector: 'app-document-sheet',
  imports: [DescriptionList, RouterLink, Totals, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0' },
  template: `
    <article
      class="flex min-w-0 flex-col gap-10 rounded-lg border border-border p-10 max-[700px]:gap-8 max-[700px]:p-5"
    >
      <div class="flex flex-wrap justify-between gap-x-12 gap-y-6">
        <section class="flex min-w-0 flex-col">
          <h2 class="mb-1.5 text-small font-medium text-text-2">{{ partyLabel() }}</h2>
          <p class="wide text-h2 font-semibold">
            <a class="entity" [routerLink]="['/empresas', party().id]">{{ party().name }}</a>
          </p>
          <ng-content select="[sheetParty]" />
        </section>
        <section class="w-[300px] max-w-full">
          <h2 class="sr-only">{{ 'documents.data' | translate }}</h2>
          <dl appDescriptionList><ng-content select="[appDescription]" /></dl>
        </section>
      </div>

      <section>
        <h2 class="sr-only">{{ 'documents.lines' | translate }}</h2>
        <!-- En el móvil la tabla se desplaza: la zona se alcanza con el teclado para moverla con las flechas. -->
        <div
          class="overflow-x-auto focus-visible:-outline-offset-2"
          tabindex="0"
          role="region"
          [attr.aria-label]="'documents.lines' | translate"
        >
          <table class="w-full text-body">
            <caption class="sr-only">
              {{
                'documents.lines' | translate
              }}
            </caption>
            <thead class="text-left text-small text-text-2">
              <tr class="border-b border-text">
                <th scope="col" class="min-w-44 py-2.5 pr-3 font-medium">
                  {{ 'ui.lines.description' | translate }}
                </th>
                <th scope="col" [class]="head">{{ 'ui.lines.quantity' | translate }}</th>
                @for (column of progress(); track column.header) {
                  <th scope="col" [class]="head">{{ column.header }}</th>
                }
                @if (totals()) {
                  <th scope="col" [class]="head">{{ 'ui.lines.unitPrice' | translate }}</th>
                  @if (discounted()) {
                    <th scope="col" [class]="head">{{ 'ui.lines.discount' | translate }}</th>
                  }
                  <th scope="col" [class]="head">{{ 'ui.lines.vat' | translate }}</th>
                  <th scope="col" [class]="head + ' pr-0'">{{ 'ui.lines.base' | translate }}</th>
                }
              </tr>
            </thead>
            <tbody>
              @for (line of lines(); track $index; let i = $index) {
                <tr class="border-b border-border align-baseline">
                  <td class="py-3 pr-3 whitespace-pre-line">{{ line.description }}</td>
                  <td [class]="cell">
                    {{ format.number(line.quantity) }}
                    {{ 'documents.units.' + line.unit | translate }}
                  </td>
                  @for (column of progress(); track column.header) {
                    @let value = column.values[i];
                    <td [class]="cell">{{ value === null ? '—' : format.number(value) }}</td>
                  }
                  @if (totals()) {
                    <td [class]="cell">{{ line.unitPrice ? format.money(line.unitPrice) : '' }}</td>
                    @if (discounted()) {
                      <td [class]="cell">
                        {{ isDiscounted(line) ? format.percent(line.discount!) : '—' }}
                      </td>
                    }
                    <td [class]="cell">{{ line.vatRate ? format.percent(line.vatRate) : '' }}</td>
                    <td class="num py-3 pl-3 text-right font-semibold whitespace-nowrap">
                      {{ line.base ? format.money(line.base) : '' }}
                    </td>
                  }
                </tr>
              }
            </tbody>
          </table>
        </div>
        @if (totals(); as amounts) {
          <app-totals
            class="mt-6"
            [rows]="rows()"
            [totalLabel]="'documents.totals.total' | translate"
            [total]="format.money(amounts.total)"
          />
        }
      </section>

      @if (notes()) {
        <section>
          <h2 class="mb-1.5 text-small font-medium text-text-2">
            {{ 'documents.notes' | translate }}
          </h2>
          <p class="max-w-[72ch] whitespace-pre-line">{{ notes() }}</p>
        </section>
      }
    </article>
  `,
})
export class DocumentSheet {
  private readonly translate = inject(TranslateService);
  private readonly language = toSignal(this.translate.stream('documents.totals.base'));
  protected readonly format = injectFormatter();
  protected readonly head = HEAD;
  protected readonly cell = CELL;

  /** «Cliente» o «Proveedor», ya traducido. */
  readonly partyLabel = input.required<string>();
  readonly party = input.required<PartyRef>();
  readonly lines = input.required<readonly SheetLine[]>();
  readonly progress = input<readonly SheetProgress[]>([]);
  readonly taxes = input<readonly DocumentTaxLine[]>([]);
  /** Sin totales, el documento no lleva precios (un albarán). */
  readonly totals = input<Pick<DocumentTotals, 'base' | 'total'>>();
  readonly notes = input<string | null>();

  protected readonly isDiscounted = (line: SheetLine) => Number(line.discount ?? 0) !== 0;
  /** Sin descuentos, la columna sobra. */
  protected readonly discounted = computed(() => this.lines().some(this.isDiscounted));

  protected readonly rows = computed(() => {
    this.language();
    const totals = this.totals();
    return totals
      ? totalsRows(
          { taxes: this.taxes(), totals },
          (key, params) => this.translate.instant(key, params) as string,
          this.format.language(),
        )
      : [];
  });
}
