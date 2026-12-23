import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { CompaniesService, type Contact } from '../../api';
import { Can } from '../../core/auth/can';
import { Session } from '../../core/auth/session';
import { Badge } from '../../ui/badge/badge';
import { Button } from '../../ui/button/button';
import { DataTable, DataTableCell, type DataTableColumn } from '../../ui/data-table/data-table';
import { Icon } from '../../ui/icon/icon';
import { Panel } from '../../ui/panel/panel';
import { Toasts } from '../../ui/toast/toast';
import { CompanyStore } from './company-store';

/**
 * Contactos de la empresa (paso 1.10): nombre y cargo, correo, teléfono y función. Borrar pide confirmación en la
 * propia fila, sin diálogos del navegador.
 */
@Component({
  selector: 'app-company-contacts-tab',
  imports: [Badge, Button, Can, DataTable, DataTableCell, Icon, Panel, RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-panel [heading]="'companies.detail.contacts.title' | translate">
      <a
        *appCan="'company:edit'"
        panelActions
        appButton
        variant="primary"
        size="sm"
        routerLink="nuevo"
      >
        <app-icon name="lucidePlus" />{{ 'companies.contacts.add' | translate }}
      </a>
      <app-data-table
        paginated="false"
        [columns]="columns()"
        [rows]="store.contacts.value() ?? []"
        [rowId]="rowId"
        [status]="status()"
        [caption]="'companies.contacts.caption' | translate: { name: store.company.value()?.name }"
        emptyIcon="lucideUsers"
        [emptyTitle]="'companies.detail.contacts.empty' | translate"
        (retry)="store.contacts.reload()"
      >
        <ng-template appCell="name" let-contact>
          <span class="flex flex-col">
            <span class="font-semibold text-text"
              >{{ contact.firstName }} {{ contact.lastName }}</span
            >
            @if (contact.jobTitle) {
              <span class="text-small text-text-2">{{ contact.jobTitle }}</span>
            }
          </span>
        </ng-template>
        <ng-template appCell="email" let-contact>
          @if (contact.email) {
            <a [href]="'mailto:' + contact.email">{{ contact.email }}</a>
          }
        </ng-template>
        <ng-template appCell="role" let-contact>
          @if (contact.role) {
            <app-badge [dot]="false">{{
              'companies.contacts.roles.' + contact.role | translate
            }}</app-badge>
          }
        </ng-template>
        <ng-template appCell="actions" let-contact>
          @if (confirming() === contact.id) {
            <span class="flex flex-wrap items-center justify-end gap-2" role="group">
              <span class="text-small">{{
                'companies.contacts.confirmDelete' | translate: { name: contact.firstName }
              }}</span>
              <button
                appButton
                size="sm"
                variant="danger"
                [loading]="deleting()"
                (click)="remove(contact)"
              >
                {{ 'companies.contacts.confirm' | translate }}
              </button>
              <button appButton size="sm" variant="ghost" (click)="confirming.set(null)">
                {{ 'companies.contacts.cancel' | translate }}
              </button>
            </span>
          } @else {
            <span class="flex justify-end gap-1">
              <a
                appButton
                variant="ghost"
                size="sm"
                iconOnly
                [routerLink]="contact.id"
                [attr.aria-label]="
                  'companies.contacts.edit' | translate: { name: fullName(contact) }
                "
              >
                <app-icon name="lucidePencil" />
              </a>
              <button
                appButton
                variant="ghost"
                size="sm"
                iconOnly
                [attr.aria-label]="
                  'companies.contacts.delete' | translate: { name: fullName(contact) }
                "
                (click)="confirming.set(contact.id)"
              >
                <app-icon name="lucideTrash2" />
              </button>
            </span>
          }
        </ng-template>
      </app-data-table>
    </app-panel>
  `,
})
export class CompanyContactsTab {
  protected readonly store = inject(CompanyStore);
  private readonly api = inject(CompaniesService);
  private readonly session = inject(Session);
  private readonly toasts = inject(Toasts);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly confirming = signal<string | null>(null);
  protected readonly deleting = signal(false);
  protected readonly rowId = (contact: Contact) => contact.id;

  protected readonly status = computed(() =>
    this.store.contacts.error() ? 'error' : this.store.contacts.isLoading() ? 'loading' : 'ready',
  );

  protected readonly columns = computed<DataTableColumn<Contact>[]>(() => [
    { id: 'name', header: 'companies.contacts.columns.name', value: (c) => c.firstName },
    {
      id: 'email',
      secondary: true,
      header: 'companies.contacts.columns.email',
      value: (c) => c.email,
    },
    {
      id: 'phone',
      secondary: true,
      header: 'companies.contacts.columns.phone',
      value: (c) => c.phone,
      numeric: false,
    },
    {
      id: 'role',
      secondary: true,
      header: 'companies.contacts.columns.role',
      value: (c) => c.role,
    },
    ...(this.session.can('company:edit')
      ? [{ id: 'actions', header: 'companies.contacts.columns.actions', value: () => '' }]
      : []),
  ]);

  protected fullName(contact: Contact): string {
    return [contact.firstName, contact.lastName].filter(Boolean).join(' ');
  }

  protected remove(contact: Contact): void {
    const companyId = this.store.companyId();
    if (!companyId || this.deleting()) {
      return;
    }
    this.deleting.set(true);
    this.api
      .deleteCompanyContact(companyId, contact.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.deleting.set(false);
          this.confirming.set(null);
          this.toasts.success(this.translate.instant('companies.contacts.deleted'));
          this.store.contacts.reload();
        },
        error: () => this.deleting.set(false),
      });
  }
}
