import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { I18n } from '../../core/i18n/i18n';
import { countryName, formatMoney } from '../../core/i18n/format';
import { Badge } from '../../ui/badge/badge';
import { Description, DescriptionList } from '../../ui/description-list/description-list';
import { Panel } from '../../ui/panel/panel';
import { CompanyHistory } from './company-history';
import { CompanyStore } from './company-store';

/** Contactos que se enseñan en el resumen; el resto, en su pestaña. */
const SUMMARY_CONTACTS = 3;

/**
 * Resumen de la ficha (paso 1.10), como en el lienzo: datos fiscales y comerciales, los primeros contactos y los
 * últimos cambios. La cuenta (facturado, pendiente) y las oportunidades llegan con la facturación y el CRM.
 */
@Component({
  selector: 'app-company-summary-tab',
  imports: [Badge, CompanyHistory, Description, DescriptionList, Panel, RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class:
      'grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] items-start gap-6 max-[1100px]:grid-cols-1',
  },
  template: `
    @if (store.company.value(); as company) {
      @let empty = 'companies.detail.fiscal.empty' | translate;
      <div class="flex min-w-0 flex-col gap-6">
        <app-panel [heading]="'companies.detail.fiscal.title' | translate">
          <div class="grid grid-cols-2 gap-6 max-[700px]:grid-cols-1">
            <dl appDescriptionList>
              <div appDescription [term]="'companies.detail.fiscal.legalName' | translate">
                {{ company.name }}
              </div>
              @if (company.tradeName) {
                <div appDescription [term]="'companies.detail.fiscal.tradeName' | translate">
                  {{ company.tradeName }}
                </div>
              }
              <div appDescription [term]="'companies.detail.fiscal.taxId' | translate" numeric>
                {{ company.taxId }}
              </div>
              <div
                appDescription
                [term]="'companies.detail.fiscal.address' | translate"
                [empty]="addressLines().length === 0"
                [emptyText]="empty"
              >
                @for (line of addressLines(); track $index) {
                  <span class="block">{{ line }}</span>
                }
              </div>
            </dl>
            <dl appDescriptionList>
              <div
                appDescription
                [term]="'companies.detail.fiscal.email' | translate"
                [empty]="!company.email"
                [emptyText]="empty"
              >
                <a [href]="'mailto:' + company.email">{{ company.email }}</a>
              </div>
              <div
                appDescription
                [term]="'companies.detail.fiscal.phone' | translate"
                numeric
                [empty]="!company.phone"
                [emptyText]="empty"
              >
                {{ company.phone }}
              </div>
              @if (company.website) {
                <div appDescription [term]="'companies.detail.fiscal.website' | translate">
                  {{ company.website }}
                </div>
              }
              <div
                appDescription
                [term]="'companies.detail.fiscal.creditLimit' | translate"
                numeric
                [empty]="!creditLimit()"
                [emptyText]="'companies.detail.fiscal.noCreditLimit' | translate"
              >
                {{ creditLimit() }}
              </div>
            </dl>
          </div>
        </app-panel>

        <app-panel flush [heading]="'companies.detail.contacts.title' | translate">
          @let contacts = store.contacts.value() ?? [];
          @if (contacts.length === 0) {
            <p class="px-5 py-4 text-text-2">{{ 'companies.detail.contacts.empty' | translate }}</p>
          } @else {
            <ul class="divide-y divide-border">
              @for (contact of contacts.slice(0, summaryContacts); track contact.id) {
                <li class="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                  <span class="flex min-w-0 flex-col">
                    <span class="font-medium">{{ contact.firstName }} {{ contact.lastName }}</span>
                    @if (contact.jobTitle) {
                      <span class="text-small text-text-2">{{ contact.jobTitle }}</span>
                    }
                  </span>
                  @if (contact.role) {
                    <app-badge
                      [tone]="contact.role === 'billing' ? 'info' : 'neutral'"
                      [dot]="false"
                      >{{ 'companies.contacts.roles.' + contact.role | translate }}</app-badge
                    >
                  }
                </li>
              }
            </ul>
          }
          <div panelFooter class="border-t border-border px-5 py-3 text-small">
            <a routerLink="contactos">{{
              'companies.detail.contacts.seeAll' | translate: { count: contacts.length }
            }}</a>
          </div>
        </app-panel>
      </div>

      <app-panel [heading]="'companies.detail.history.title' | translate">
        <a panelActions class="text-small" routerLink="historial">{{
          'companies.detail.history.seeAll' | translate
        }}</a>
        <app-company-history [companyId]="company.id" [limit]="5" [version]="company.updatedAt" />
      </app-panel>
    }
  `,
})
export class CompanySummaryTab {
  protected readonly store = inject(CompanyStore);
  private readonly i18n = inject(I18n);
  protected readonly summaryContacts = SUMMARY_CONTACTS;

  protected readonly addressLines = computed(() => {
    const address = this.store.company.value()?.address;
    if (!address) {
      return [];
    }
    const place = [address.postalCode, address.city].filter(Boolean).join(' ');
    const region = [place, address.province].filter(Boolean).join(', ');
    const lines = [address.line1, address.line2, region].filter((line): line is string => !!line);
    return lines.length && address.country !== 'ES'
      ? [...lines, countryName(address.country, this.i18n.current())]
      : lines;
  });

  protected readonly creditLimit = computed(() => {
    const limit = this.store.company.value()?.creditLimit;
    return limit ? formatMoney(limit, this.i18n.current()) : '';
  });
}
