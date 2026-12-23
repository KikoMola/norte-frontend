import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { Search } from '../../ui/search/search';
import { Segmented, type SegmentedOption } from '../../ui/segmented/segmented';
import type { CursorList } from './cursor-list';

/**
 * Búsqueda y filtro de un {@link CursorList}, para la barra de app-data-table. Las etiquetas de los filtros salen de
 * `filterKeys` + el valor: `sales.quotes.filter.open`.
 *
 *   <app-list-toolbar tableToolbar [list]="list" [search]="…" [filters]="filters" filterKeys="sales.quotes.filter." />
 */
@Component({
  selector: 'app-list-toolbar',
  imports: [Search, Segmented, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-wrap items-center gap-2 pb-4' },
  template: `
    @if (search(); as label) {
      <app-search
        class="max-w-[360px] flex-[1_1_240px] max-[700px]:max-w-none max-[700px]:basis-full"
        [(value)]="list().searchText"
        [placeholder]="label"
        [label]="label"
      />
    }
    @if (filters().length) {
      <app-segmented
        [label]="'common.status' | translate"
        [options]="options()"
        [(value)]="list().filter"
      />
    }
    <ng-content />
  `,
})
export class ListToolbar<F extends string> {
  private readonly translate = inject(TranslateService);
  private readonly language = toSignal(this.translate.stream('common.status'));

  readonly list = input.required<Pick<CursorList<unknown, F>, 'searchText' | 'filter'>>();
  /** Qué se busca, ya traducido: «Buscar por número o cliente». Sin él, no hay buscador. */
  readonly search = input<string>();
  readonly filters = input<readonly F[]>([]);
  readonly filterKeys = input('');

  protected readonly options = computed<SegmentedOption<F>[]>(() => {
    this.language();
    return this.filters().map((value) => ({
      value,
      label: this.translate.instant(this.filterKeys() + value) as string,
    }));
  });
}
