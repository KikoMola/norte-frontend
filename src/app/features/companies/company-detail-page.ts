import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { filter, map } from 'rxjs';

import { Can } from '../../core/auth/can';
import { Session } from '../../core/auth/session';
import { I18n } from '../../core/i18n/i18n';
import { Badge } from '../../ui/badge/badge';
import { Breadcrumbs } from '../../ui/breadcrumbs/breadcrumbs';
import { Button } from '../../ui/button/button';
import { Icon } from '../../ui/icon/icon';
import { PageHeader } from '../../ui/page-header/page-header';
import { type TabItem, Tabs } from '../../ui/tabs/tabs';
import { CompanyStore } from './company-store';

/** Valor de la pestaña Resumen, que es la ruta vacía de la ficha. */
const SUMMARY_TAB = 'resumen';

/**
 * Ficha de empresa (paso 1.10): cabecera con la razón social, si es cliente o proveedor, NIF y población, y pestañas Resumen, Contactos e Historial. Oportunidades, Facturas y Documentos llegan con sus
 * pasos. Las pestañas son enlaces: cada una tiene su URL y el botón Atrás funciona.
 */
@Component({
  selector: 'app-company-detail-page',
  imports: [
    Badge,
    Breadcrumbs,
    Button,
    Can,
    Icon,
    PageHeader,
    RouterLink,
    RouterOutlet,
    Tabs,
    TranslatePipe,
  ],
  providers: [CompanyStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if (store.company.error(); as error) {
      <div class="flex flex-col items-start gap-4" role="alert">
        <p>
          {{
            (isNotFound(error) ? 'companies.detail.notFound' : 'companies.detail.loadError')
              | translate
          }}
        </p>
        <div class="flex flex-wrap gap-2">
          @if (!isNotFound(error)) {
            <button appButton size="sm" (click)="store.company.reload()">
              <app-icon name="lucideRefreshCw" />{{ 'ui.table.retry' | translate }}
            </button>
          }
          <a appButton variant="ghost" size="sm" routerLink="/empresas">
            <app-icon name="lucideChevronLeft" />{{ 'companies.detail.back' | translate }}
          </a>
        </div>
      </div>
    } @else if (store.company.value(); as company) {
      <app-page-header [heading]="company.name" [floating]="false">
        <app-breadcrumbs
          headerTop
          [label]="'ui.breadcrumb' | translate"
          [items]="[
            { label: 'companies.detail.breadcrumb' | translate, link: '/empresas' },
            { label: company.name },
          ]"
        />
        @if (company.isCustomer) {
          <app-badge headerBadge [dot]="false">{{
            'companies.detail.customer' | translate
          }}</app-badge>
        }
        @if (company.isSupplier) {
          <app-badge headerBadge [dot]="false">{{
            'companies.detail.supplier' | translate
          }}</app-badge>
        }
        <p headerMeta class="flex flex-wrap gap-x-5 gap-y-1 text-text-2">
          <span class="num"
            >{{ 'companies.detail.fiscal.taxId' | translate }} {{ company.taxId }}</span
          >
          @if (place()) {
            <span>{{ place() }}</span>
          }
          @if (company.isCustomer) {
            <span>{{ 'companies.detail.since' | translate: { date: since() } }}</span>
          }
        </p>
        <a *appCan="'company:edit'" appButton routerLink="editar">
          <app-icon name="lucidePencil" />{{ 'companies.detail.edit' | translate }}
        </a>
        @if (session.modules().has('crm') && session.can('activity:edit')) {
          <a
            appButton
            variant="primary"
            routerLink="/actividades/nueva"
            [queryParams]="{ empresa: company.id }"
          >
            <app-icon name="lucidePlus" />{{ 'companies.detail.logActivity' | translate }}
          </a>
        }
      </app-page-header>

      <app-tabs
        [label]="'companies.detail.tabs.label' | translate"
        [tabs]="tabs()"
        [value]="activeTab()"
        (valueChange)="openTab($event)"
      >
        <router-outlet />
      </app-tabs>
    } @else {
      <div class="flex flex-col gap-4" aria-busy="true" role="status">
        <span class="sr-only">{{ 'ui.table.loading' | translate }}</span>
        <div class="h-10 w-1/3 rounded-r bg-surface-3" aria-hidden="true"></div>
        <div class="h-64 rounded-r bg-surface-2" aria-hidden="true"></div>
      </div>
    }
  `,
})
export class CompanyDetailPage {
  protected readonly store = inject(CompanyStore);
  protected readonly session = inject(Session);
  private readonly i18n = inject(I18n);

  /** Parámetro de la ruta (withComponentInputBinding). */
  readonly companyId = input.required<string>();

  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly translate = inject(TranslateService);
  /** Emite cuando llegan las traducciones de empresas (se cargan con la ruta) y en cada cambio de idioma. */
  private readonly language = toSignal(this.translate.stream('companies.detail.tabs.summary'));

  /** Cambia con cada navegación: la pestaña activa sale de la ruta hija (vacía, contactos o historial). */
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(() => this.router.url),
    ),
    { initialValue: this.router.url },
  );

  protected readonly activeTab = computed(() => {
    this.url();
    return this.route.firstChild?.snapshot.url[0]?.path ?? SUMMARY_TAB;
  });

  protected readonly tabs = computed<TabItem[]>(() => {
    this.language();
    return [
      { value: SUMMARY_TAB, label: this.translate.instant('companies.detail.tabs.summary') },
      {
        value: 'contactos',
        label: this.translate.instant('companies.detail.tabs.contacts'),
        count: this.store.contacts.value()?.length,
      },
      ...(this.session.can('opportunity:read') && this.session.modules().has('crm')
        ? [
            {
              value: 'oportunidades',
              label: this.translate.instant('companies.detail.tabs.opportunities') as string,
            },
          ]
        : []),
      { value: 'historial', label: this.translate.instant('companies.detail.tabs.history') },
    ];
  });

  protected openTab(tab: string | undefined): void {
    if (!tab) {
      return;
    }
    void this.router.navigate(tab === SUMMARY_TAB ? ['.'] : [tab], { relativeTo: this.route });
  }

  protected readonly place = computed(() => {
    const address = this.store.company.value()?.address;
    return [address?.city, address?.province].filter(Boolean).join(', ');
  });

  protected readonly since = computed(() => {
    const createdAt = this.store.company.value()?.createdAt;
    return createdAt
      ? new Intl.DateTimeFormat(this.i18n.current(), { month: 'long', year: 'numeric' }).format(
          new Date(createdAt),
        )
      : '';
  });

  constructor() {
    effect(() => this.store.companyId.set(this.companyId()));
  }

  protected isNotFound(error: unknown): boolean {
    const cause = error instanceof Error && 'cause' in error ? error.cause : error;
    return cause instanceof HttpErrorResponse && cause.status === 404;
  }
}
