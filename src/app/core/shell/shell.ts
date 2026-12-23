import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  Injector,
  signal,
} from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { Button } from '../../ui/button/button';
import { Icon } from '../../ui/icon/icon';
import { Kbd } from '../../ui/kbd/kbd';
import { Logo } from '../../ui/logo/logo';
import { NavGroup, Sidebar } from '../../ui/sidebar/sidebar';
import { Topbar } from '../../ui/topbar/topbar';
import { type BusinessModule } from '../../api';
import { type Permission } from '../auth/permissions';
import { Session } from '../auth/session';
import { Account } from './account';
import type { PaletteAction } from './command-palette-dialog';

const COLLAPSED_KEY = 'norte.sidebar.collapsed';

/** Entrada del menú con lo que exige para verse: un permiso y, si es de un módulo contratable, el módulo. */
type ShellNavItem = NavGroup['items'][number] & {
  permission?: Permission;
  module?: BusinessModule;
};
interface ShellNavGroup {
  title?: string;
  items: ShellNavItem[];
}

const NAV: ShellNavGroup[] = [
  { items: [{ label: 'shell.nav.home', icon: 'lucideHouse', route: '/', exact: true }] },
  {
    title: 'shell.nav.groups.crm',
    items: [
      {
        label: 'shell.nav.companies',
        icon: 'lucideBuilding2',
        route: '/empresas',
        permission: 'company:read',
      },
      {
        label: 'shell.nav.opportunities',
        icon: 'lucideKanban',
        route: '/oportunidades',
        permission: 'opportunity:read',
        module: 'crm',
      },
      {
        label: 'shell.nav.activities',
        icon: 'lucideCalendar',
        route: '/actividades',
        permission: 'activity:read',
        module: 'crm',
      },
    ],
  },
  {
    title: 'shell.nav.groups.sales',
    items: [
      {
        label: 'shell.nav.quotes',
        icon: 'lucideFileText',
        route: '/presupuestos',
        permission: 'quote:read',
        module: 'sales',
      },
      {
        label: 'shell.nav.salesOrders',
        icon: 'lucideClipboardList',
        route: '/pedidos',
        permission: 'sales-order:read',
        module: 'sales',
      },
      {
        label: 'shell.nav.deliveryNotes',
        icon: 'lucideTruck',
        route: '/albaranes',
        permission: 'sales-order:read',
        module: 'sales',
      },
      {
        label: 'shell.nav.invoices',
        icon: 'lucideReceipt',
        route: '/facturas',
        permission: 'invoice:read',
        module: 'invoicing',
      },
    ],
  },
  {
    title: 'shell.nav.groups.purchasing',
    items: [
      {
        label: 'shell.nav.purchaseOrders',
        icon: 'lucideShoppingCart',
        route: '/pedidos-a-proveedor',
        permission: 'purchase-order:read',
        module: 'purchasing',
      },
      {
        label: 'shell.nav.goodsReceipts',
        icon: 'lucidePackageCheck',
        route: '/recepciones',
        permission: 'purchase-order:read',
        module: 'purchasing',
      },
      {
        label: 'shell.nav.supplierInvoices',
        icon: 'lucideFileInput',
        route: '/facturas-recibidas',
        permission: 'supplier-invoice:read',
        module: 'purchasing',
      },
    ],
  },
  {
    title: 'shell.nav.groups.catalog',
    items: [
      {
        label: 'shell.nav.products',
        icon: 'lucidePackage',
        route: '/productos',
        permission: 'product:read',
      },
      {
        label: 'shell.nav.inventory',
        icon: 'lucideBoxes',
        route: '/inventario',
        permission: 'inventory:read',
        module: 'inventory',
      },
    ],
  },
  {
    title: 'shell.nav.groups.finance',
    items: [
      {
        label: 'shell.nav.treasury',
        icon: 'lucideLandmark',
        route: '/tesoreria',
        permission: 'treasury:read',
        module: 'treasury',
      },
      {
        label: 'shell.nav.accounting',
        icon: 'lucideBookOpen',
        route: '/contabilidad',
        permission: 'accounting:read',
        module: 'accounting',
      },
    ],
  },
  {
    items: [
      {
        label: 'shell.nav.settings',
        icon: 'lucideSettings',
        route: '/ajustes',
        permission: 'settings:read',
      },
    ],
  },
];

/** La paleta de comandos lleva a cada sección del menú; las acciones de crear las pone ella (se carga aparte). */
const SECTIONS: PaletteAction[] = NAV.flatMap((group) => group.items);

/**
 * Shell de la aplicación (paso 0.28): un marco de piedra con la navegación y, sobre él, la hoja de trabajo. En
 * escritorio no hay barra superior: la marca, el buscador (Ctrl K), las secciones y la cuenta están en la barra
 * lateral, y arriba queda la cabecera de cada página con sus acciones. En el móvil, una barra con el menú y el buscador.
 *
 * El contenido define `--gutter`, el margen lateral: 40 px, o lo que haga falta para que no pase de 1400 px centrado.
 * Lo que va a sangre (la cabecera de página, el tablero) lo compensa con márgenes negativos.
 */
@Component({
  selector: 'app-shell',
  imports: [
    Account,
    Button,
    Icon,
    Kbd,
    Logo,
    RouterLink,
    RouterOutlet,
    Sidebar,
    Topbar,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'flex min-h-dvh items-start',
    '(document:keydown)': 'shortcut($event)',
  },
  template: `
    <a
      href="#main"
      class="sr-only z-[60] rounded-r bg-surface px-4 py-2 focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >{{ 'shell.skipToContent' | translate }}</a
    >

    <div class="sticky top-0 z-20 h-dvh shrink-0 max-[900px]:hidden">
      <app-sidebar
        [groups]="nav()"
        [(collapsed)]="collapsed"
        [label]="'shell.nav.label' | translate"
        [homeLabel]="'shell.homeLink' | translate"
        [collapseLabel]="'shell.collapse' | translate"
        [expandLabel]="'shell.expand' | translate"
      >
        <!-- Paleta de comandos (paso 2.8); también con Ctrl+K. Se descarga al abrirla. -->
        <button
          sidebarTop
          type="button"
          class="flex h-9 shrink-0 cursor-pointer items-center gap-2.5 rounded-r border border-border-strong/60 bg-surface text-left text-text-2 transition-colors duration-100 hover:border-border-strong"
          [class]="collapsed() ? 'w-10 justify-center' : 'w-full pr-1.5 pl-2.5'"
          aria-haspopup="dialog"
          aria-keyshortcuts="Control+K"
          (click)="openPalette()"
        >
          <app-icon name="lucideSearch" [size]="17" />
          <span class="sr-only">{{ 'palette.placeholder' | translate }}</span>
          @if (!collapsed()) {
            <span class="flex-1" aria-hidden="true">{{ 'palette.search' | translate }}</span>
            <kbd appKbd aria-hidden="true">Ctrl K</kbd>
          }
        </button>
        <app-account sidebarEnd [compact]="collapsed()" />
      </app-sidebar>
    </div>

    <div
      class="@container/main flex min-h-dvh min-w-0 flex-1 flex-col border-border bg-surface min-[901px]:border-l"
    >
      <app-topbar class="min-[901px]:hidden">
        <!-- La navegación es un cajón modal (mobile-nav.ts), que se descarga al abrirlo por primera vez. -->
        <button
          appButton
          variant="ghost"
          iconOnly
          [attr.aria-label]="'shell.openMenu' | translate"
          aria-haspopup="dialog"
          (click)="openMenu()"
        >
          <app-icon name="lucideMenu" [size]="20" />
        </button>
        <a
          routerLink="/"
          class="flex items-center gap-2 text-text no-underline"
          [attr.aria-label]="'shell.homeLink' | translate"
        >
          <app-logo [size]="24" />
          <span class="wide text-brand font-bold">{{ 'app.name' | translate }}</span>
        </a>
        <button
          topbarEnd
          appButton
          variant="ghost"
          iconOnly
          aria-haspopup="dialog"
          [attr.aria-label]="'palette.placeholder' | translate"
          (click)="openPalette()"
        >
          <app-icon name="lucideSearch" [size]="20" />
        </button>
      </app-topbar>

      <main
        id="main"
        tabindex="-1"
        class="flex flex-1 flex-col gap-6 px-(--gutter) pb-16 outline-none [--gutter:max(40px,calc((100cqw-1400px)/2))] max-[900px]:gap-5 max-[900px]:pb-10 max-[900px]:[--gutter:16px] [&>router-outlet]:hidden"
      >
        <router-outlet />
      </main>
    </div>
  `,
})
export class Shell {
  protected readonly session = inject(Session);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private paletteOpen = false;

  protected readonly collapsed = signal(this.readCollapsed());

  /**
   * Etiquetas como claves de traducción: la barra lateral las traduce y cambian con el idioma. Solo se ve lo que el
   * usuario puede usar (pasos 1.2 y 1.3); los grupos que se quedan vacíos desaparecen.
   */
  protected readonly nav = computed<NavGroup[]>(() =>
    NAV.map((group) => ({
      title: group.title,
      items: group.items
        .filter((item) => !item.permission || this.session.can(item.permission))
        .filter((item) => !item.module || this.session.hasModule(item.module))
        .map(({ label, icon, route, exact }) => ({ label, icon, route, exact })),
    })).filter((group) => group.items.length > 0),
  );

  constructor() {
    effect(() => {
      this.document.defaultView?.localStorage?.setItem(COLLAPSED_KEY, String(this.collapsed()));
    });
  }

  /** Ctrl+K (⌘K en Mac) abre la paleta de comandos desde cualquier sitio. */
  protected shortcut(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      void this.openPalette();
    }
  }

  /** Carga la paleta la primera vez (no va en el bundle inicial) y la abre con las acciones del usuario. */
  protected async openPalette(): Promise<void> {
    if (this.paletteOpen) {
      return;
    }
    this.paletteOpen = true;
    const [{ CommandPaletteDialog }, { Dialogs }] = await Promise.all([
      import('./command-palette-dialog'),
      import('../../ui/dialog/dialog'),
    ]);
    this.injector
      .get(Dialogs)
      .open(CommandPaletteDialog, SECTIONS, this.injector)
      .subscribe({ complete: () => (this.paletteOpen = false) });
  }

  /** Carga el cajón la primera vez (no va en el bundle inicial) y lo abre con la navegación actual. */
  protected async openMenu(): Promise<void> {
    const [{ MobileNav }, { Dialogs }] = await Promise.all([
      import('./mobile-nav'),
      import('../../ui/dialog/dialog'),
    ]);
    this.injector.get(Dialogs).open(MobileNav, this.nav(), this.injector);
  }

  private readCollapsed(): boolean {
    try {
      return this.document.defaultView?.localStorage?.getItem(COLLAPSED_KEY) === 'true';
    } catch {
      return false;
    }
  }
}
