import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { NgpDialog, NgpDialogOverlay } from 'ng-primitives/dialog';
import { catchError, map, of } from 'rxjs';

import { SearchService } from '../../api/generated/endpoints/search/search.service';
import type { DocumentHit, SearchHit } from '../../api/generated/model';
import {
  type CommandGroup,
  type CommandItem,
  CommandPalette,
} from '../../ui/command-palette/command-palette';
import { injectDialogClose, injectDialogData } from '../../ui/dialog/dialog';
import type { IconName } from '../../ui/icon/icon';
import { Session } from '../auth/session';
import type { Permission } from '../auth/permissions';
import type { BusinessModule } from '../../api/generated/model';

/** Una acción de la paleta: ir a una sección o crear algo. `label` es una clave de traducción. */
export interface PaletteAction {
  label: string;
  icon: IconName;
  route: string;
  permission?: Permission;
  module?: BusinessModule;
}

const SEARCH_DEBOUNCE_MS = 200;

/** Cada opción lleva a dónde navega al elegirla. */
type RoutedItem = CommandItem & { route: unknown[] };

/** La API da los documentos aparte; en la paleta salen juntos. */
type Hit = SearchHit | DocumentHit;

const KIND_ICONS: Record<Hit['kind'], IconName> = {
  company: 'lucideBuilding2',
  contact: 'lucideUsers',
  opportunity: 'lucideKanban',
  invoice: 'lucideReceipt',
  quote: 'lucideFileText',
  sales_order: 'lucideClipboardList',
  purchase_order: 'lucideShoppingCart',
  supplier_invoice: 'lucideFileInput',
};

const KIND_ORDER: Hit['kind'][] = [
  'company',
  'contact',
  'opportunity',
  'quote',
  'sales_order',
  'invoice',
  'purchase_order',
  'supplier_invoice',
];

/** Crear lo habitual; van antes que las secciones. Como ellas, solo salen las que el usuario puede usar. */
const CREATE_ACTIONS: PaletteAction[] = [
  {
    label: 'palette.actions.newOpportunity',
    icon: 'lucidePlus',
    route: '/oportunidades/nueva',
    permission: 'opportunity:edit',
    module: 'crm',
  },
  {
    label: 'palette.actions.newActivity',
    icon: 'lucidePlus',
    route: '/actividades/nueva',
    permission: 'activity:edit',
    module: 'crm',
  },
  {
    label: 'palette.actions.newQuote',
    icon: 'lucidePlus',
    route: '/presupuestos/nuevo',
    permission: 'quote:edit',
    module: 'sales',
  },
  {
    label: 'palette.actions.newSalesOrder',
    icon: 'lucidePlus',
    route: '/pedidos/nuevo',
    permission: 'sales-order:edit',
    module: 'sales',
  },
  {
    label: 'palette.actions.newInvoice',
    icon: 'lucidePlus',
    route: '/facturas/nueva',
    permission: 'invoice:edit',
    module: 'invoicing',
  },
  {
    label: 'palette.actions.newPurchaseOrder',
    icon: 'lucidePlus',
    route: '/pedidos-a-proveedor/nuevo',
    permission: 'purchase-order:edit',
    module: 'purchasing',
  },
  {
    label: 'palette.actions.newSupplierInvoice',
    icon: 'lucidePlus',
    route: '/facturas-recibidas/nueva',
    permission: 'supplier-invoice:edit',
    module: 'purchasing',
  },
  {
    label: 'palette.actions.newCompany',
    icon: 'lucidePlus',
    route: '/empresas/nueva',
    permission: 'company:edit',
  },
];

/** Sin tildes y en minúsculas, para comparar lo escrito con las acciones. */
const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

/**
 * Paleta de comandos (paso 2.8) en un diálogo modal: acciones (ir a una sección, crear algo) y, al escribir, empresas,
 * contactos, oportunidades y documentos de `GET /search`. El shell la descarga la primera vez que se abre (Ctrl+K o el
 * botón de la barra superior), así no pesa en el bundle inicial.
 */
@Component({
  selector: 'app-command-palette-dialog',
  imports: [CommandPalette, NgpDialog, NgpDialogOverlay, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      ngpDialogOverlay
      class="fixed inset-0 z-50 flex items-start justify-center bg-overlay px-4 pt-[12vh] data-enter:animate-fade-in data-exit:animate-fade-out max-[700px]:pt-4"
    >
      <div
        ngpDialog
        class="flex max-h-[70vh] w-full max-w-[640px] flex-col overflow-hidden rounded-lg border border-border bg-surface shadow-pop outline-none data-enter:animate-overlay-in data-exit:animate-overlay-out"
        [attr.aria-label]="'palette.label' | translate"
      >
        <app-command-palette
          [groups]="groups()"
          [(query)]="query"
          [label]="'palette.label' | translate"
          [placeholder]="'palette.placeholder' | translate"
          [emptyText]="emptyText()"
          (picked)="open($event)"
        />
      </div>
    </div>
  `,
})
export class CommandPaletteDialog {
  private readonly actions = [...CREATE_ACTIONS, ...injectDialogData<PaletteAction[]>()];
  private readonly close = injectDialogClose();
  private readonly api = inject(SearchService);
  private readonly session = inject(Session);
  private readonly router = inject(Router);
  private readonly translate = inject(TranslateService);
  private readonly language = toSignal(this.translate.stream('palette.label'));

  protected readonly query = signal('');
  private readonly debounced = signal('');

  private readonly results = rxResource({
    params: () => (this.debounced().length >= 2 ? this.debounced() : undefined),
    stream: ({ params }) =>
      this.api.search({ q: params, limit: 5 }).pipe(
        map((found): Hit[] => [...found.items, ...(found.documents ?? [])]),
        catchError(() => of([] as Hit[])),
      ),
  });

  protected readonly groups = computed<CommandGroup[]>(() => {
    this.language();
    const text = fold(this.query().trim());
    const actions: RoutedItem[] = this.actions
      .filter((action) => !action.permission || this.session.can(action.permission))
      .filter((action) => !action.module || this.session.hasModule(action.module))
      .map((action) => ({ action, label: this.translate.instant(action.label) as string }))
      .filter(({ label }) => !text || fold(label).includes(text))
      .map(({ action, label }) => ({
        id: `action-${action.route}`,
        label,
        icon: action.icon,
        route: [action.route],
      }));
    const hits = text.length >= 2 ? (this.results.value() ?? []) : [];
    return [
      { label: this.translate.instant('palette.groups.actions') as string, items: actions },
      ...KIND_ORDER.map((kind) => ({
        label: this.translate.instant(`palette.groups.${kind}`) as string,
        items: hits
          .filter((hit) => hit.kind === kind)
          .map((hit) => ({
            id: `${kind}-${hit.id}`,
            label: hit.title,
            detail: hit.detail,
            icon: KIND_ICONS[kind],
            route: route(hit),
          })),
      })),
    ];
  });

  protected readonly emptyText = computed(() => {
    this.language();
    const text = this.query().trim();
    return text && !this.results.isLoading()
      ? (this.translate.instant('palette.empty', { q: text }) as string)
      : '';
  });

  constructor() {
    effect((onCleanup) => {
      const text = this.query().trim();
      const timer = setTimeout(() => this.debounced.set(text), SEARCH_DEBOUNCE_MS);
      onCleanup(() => clearTimeout(timer));
    });
  }

  protected open(item: CommandItem): void {
    this.close();
    void this.router.navigate((item as RoutedItem).route);
  }
}

function route(hit: Hit): unknown[] {
  switch (hit.kind) {
    case 'company':
      return ['/empresas', hit.id];
    case 'contact':
      return ['/empresas', hit.companyId, 'contactos'];
    case 'opportunity':
      return ['/oportunidades', hit.id];
    case 'quote':
      return ['/presupuestos', hit.id];
    case 'sales_order':
      return ['/pedidos', hit.id];
    case 'invoice':
      return ['/facturas', hit.id];
    case 'purchase_order':
      return ['/pedidos-a-proveedor', hit.id];
    case 'supplier_invoice':
      return ['/facturas-recibidas', hit.id];
  }
}
