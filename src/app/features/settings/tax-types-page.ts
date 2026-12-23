import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { map } from 'rxjs';

import { TaxesService, type TaxType } from '../../api';
import { Can } from '../../core/auth/can';
import { I18n } from '../../core/i18n/i18n';
import { formatDate, formatPercent } from '../../core/i18n/format';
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
 * Tipos impositivos (paso 1.12): IVA y retenciones del tenant, cada uno con el porcentaje que rige hoy. Lo que cambia
 * con la ley se edita añadiendo un tramo con su fecha de entrada en vigor, sin tocar los productos.
 */
@Component({
  selector: 'app-tax-types-page',
  imports: [Badge, Button, Can, DataTable, DataTableCell, Icon, Panel, RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-8' },
  template: `
    <header class="flex flex-wrap items-start justify-between gap-4">
      <div class="flex max-w-[620px] flex-col gap-1">
        <h2 class="wide text-h2">{{ 'settings.taxes.title' | translate }}</h2>
        <p class="text-text-2">{{ 'settings.taxes.help' | translate }}</p>
      </div>
      <a *appCan="'settings:edit'" appButton variant="primary" routerLink="nuevo">
        <app-icon name="lucidePlus" />{{ 'settings.taxes.new' | translate }}
      </a>
    </header>

    @for (group of groups(); track group.kind) {
      <app-panel [heading]="group.title">
        <app-data-table
          [columns]="group.kind === 'vat' ? vatColumns() : withholdingColumns()"
          [rows]="group.items"
          [rowId]="rowId"
          [status]="status()"
          [paginated]="false"
          [caption]="group.title"
          emptyIcon="lucideSearch"
          [emptyTitle]="'settings.taxes.empty' | translate"
          (retry)="types.reload()"
        >
          <ng-template appCell="name" let-row>
            <span class="flex flex-wrap items-center gap-2">
              <a class="entity" [routerLink]="row.id">{{ row.name }}</a>
              @if (row.isDefault) {
                <app-badge [dot]="false">{{ 'settings.taxes.default' | translate }}</app-badge>
              }
            </span>
          </ng-template>
        </app-data-table>
      </app-panel>
    }
  `,
})
export class TaxTypesPage {
  private readonly api = inject(TaxesService);
  private readonly i18n = inject(I18n);
  private readonly translate = inject(TranslateService);
  /** Emite cuando llegan las traducciones de Ajustes (se cargan con la ruta) y en cada cambio de idioma. */
  private readonly language = toSignal(this.translate.stream('settings.title'));

  protected readonly types = rxResource({
    stream: () => this.api.listTaxTypes().pipe(map((list) => list.items)),
  });

  protected readonly status = computed<DataTableStatus>(() =>
    this.types.isLoading() ? 'loading' : this.types.error() ? 'error' : 'ready',
  );

  protected readonly groups = computed(() => {
    this.language();
    const all = this.types.value() ?? [];
    return (['vat', 'withholding'] as const).map((kind) => ({
      kind,
      title: this.translate.instant(`settings.taxes.kinds.${kind}`) as string,
      items: all.filter((type) => type.kind === kind),
    }));
  });

  protected readonly rowId = (type: TaxType) => type.id;

  /** Lee el idioma para que las columnas (porcentajes y fechas) se rehagan al cambiarlo; no añade columnas. */
  private languageTick(): DataTableColumn<TaxType>[] {
    this.i18n.current();
    return [];
  }

  private readonly rate = (type: TaxType) =>
    type.currentRate ? formatPercent(type.currentRate.rate, this.i18n.current()) : '—';
  private readonly since = (type: TaxType) =>
    type.currentRate ? formatDate(type.currentRate.validFrom, this.i18n.current()) : '—';

  protected readonly vatColumns = computed<DataTableColumn<TaxType>[]>(() => [
    ...this.languageTick(),
    { id: 'name', header: 'settings.taxes.columns.name', value: (type) => type.name },
    { id: 'rate', header: 'settings.taxes.columns.rate', value: this.rate, numeric: true },
    {
      id: 'surcharge',
      secondary: true,
      labelled: true,
      header: 'settings.taxes.columns.surcharge',
      value: (type) =>
        type.currentRate?.equivalenceSurcharge
          ? formatPercent(type.currentRate.equivalenceSurcharge, this.i18n.current())
          : '—',
      numeric: true,
    },
    {
      id: 'since',
      secondary: true,
      labelled: true,
      header: 'settings.taxes.columns.since',
      value: this.since,
      numeric: true,
    },
  ]);

  protected readonly withholdingColumns = computed<DataTableColumn<TaxType>[]>(() => [
    ...this.languageTick(),
    { id: 'name', header: 'settings.taxes.columns.name', value: (type) => type.name },
    { id: 'rate', header: 'settings.taxes.columns.rate', value: this.rate, numeric: true },
    {
      id: 'since',
      secondary: true,
      labelled: true,
      header: 'settings.taxes.columns.since',
      value: this.since,
      numeric: true,
    },
  ]);
}
