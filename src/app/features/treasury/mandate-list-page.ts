import { ChangeDetectionStrategy, Component, Injector, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { type DirectDebitMandate, DirectDebitsService } from '../../api';
import { Session } from '../../core/auth/session';
import { injectConfirm } from '../../core/forms/confirm';
import { Actions } from '../../core/http/actions';
import { toProblem } from '../../core/http/http-context';
import { injectFormatter } from '../../core/i18n/formatter';
import { Badge } from '../../ui/badge/badge';
import { Button } from '../../ui/button/button';
import { DataTable, DataTableCell, type DataTableColumn } from '../../ui/data-table/data-table';
import { Dialogs } from '../../ui/dialog/dialog';
import { Icon } from '../../ui/icon/icon';
import { PageHeader } from '../../ui/page-header/page-header';
import { Toasts } from '../../ui/toast/toast';
import { MandateDialog } from './mandate-dialog';
import { formatIban } from './treasury-format';
import { TreasuryNav } from './treasury-nav';

/** Mandatos SEPA: la autorización firmada con la que un cliente deja que se le giren recibos. */
@Component({
  selector: 'app-mandate-list-page',
  imports: [Badge, Button, DataTable, DataTableCell, Icon, PageHeader, TranslatePipe, TreasuryNav],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-page-header [heading]="'treasury.mandates.title' | translate">
      @if (canEdit) {
        <button appButton type="button" variant="primary" (click)="create()">
          <app-icon name="lucidePlus" />{{ 'treasury.mandates.new' | translate }}
        </button>
      }
    </app-page-header>
    <app-treasury-nav />

    <app-data-table
      [columns]="columns()"
      [rows]="rows()"
      [rowId]="rowId"
      [status]="status()"
      [traceId]="traceId()"
      [caption]="'treasury.mandates.title' | translate"
      [paginated]="false"
      emptyIcon="lucideLandmark"
      [emptyTitle]="'treasury.mandates.emptyTitle' | translate"
      [emptyBody]="'treasury.mandates.emptyBody' | translate"
      (retry)="mandates.reload()"
    >
      <ng-template appCell="customer" let-mandate>
        <span class="font-semibold">{{ mandate.company.name }}</span>
      </ng-template>
      <ng-template appCell="state" let-mandate>
        <app-badge [tone]="mandate.active ? 'ok' : 'neutral'">{{
          'treasury.mandates.state.' + (mandate.active ? 'active' : 'revoked') | translate
        }}</app-badge>
      </ng-template>
      <ng-template appCell="action" let-mandate>
        @if (mandate.active) {
          <button
            appButton
            size="sm"
            type="button"
            [attr.aria-label]="
              'treasury.mandates.revokeOf' | translate: { name: mandate.company.name }
            "
            (click)="revoke(mandate)"
          >
            {{ 'treasury.mandates.revoke' | translate }}
          </button>
        }
      </ng-template>
    </app-data-table>
  `,
})
export class MandateListPage {
  private readonly api = inject(DirectDebitsService);
  private readonly confirm = injectConfirm();
  private readonly dialogs = inject(Dialogs);
  private readonly injector = inject(Injector);
  private readonly toasts = inject(Toasts);
  private readonly translate = inject(TranslateService);
  private readonly format = injectFormatter();
  private readonly actions = new Actions<'revoke'>();
  protected readonly canEdit = inject(Session).can('treasury:edit');

  protected readonly mandates = rxResource({ stream: () => this.api.listDirectDebitMandates() });
  protected readonly rows = computed(() =>
    this.mandates.hasValue() ? this.mandates.value().items : [],
  );
  protected readonly status = computed(() =>
    this.mandates.isLoading() ? 'loading' : this.mandates.error() ? 'error' : 'ready',
  );
  protected readonly traceId = computed(() => toProblem(this.mandates.error())?.traceId);
  protected readonly rowId = (mandate: DirectDebitMandate) => mandate.id;

  protected readonly columns = computed<DataTableColumn<DirectDebitMandate>[]>(() => [
    {
      id: 'customer',
      header: 'treasury.mandates.customer',
      value: (mandate) => mandate.company.name,
    },
    {
      id: 'reference',
      header: 'treasury.mandates.reference',
      value: (mandate) => mandate.reference,
      secondary: true,
      labelled: true,
    },
    {
      id: 'iban',
      header: 'treasury.mandates.iban',
      value: (mandate) => formatIban(mandate.iban),
      secondary: true,
    },
    {
      id: 'signedOn',
      header: 'treasury.mandates.signedOn',
      value: (mandate) => this.format.date(mandate.signedOn),
      numeric: true,
      secondary: true,
      labelled: true,
    },
    { id: 'state', header: 'treasury.mandates.stateHeading', value: () => '' },
    ...(this.canEdit
      ? [{ id: 'action', header: 'treasury.mandates.action', value: () => '', numeric: true }]
      : []),
  ]);

  protected create(): void {
    this.dialogs
      .open<undefined, DirectDebitMandate>(MandateDialog, undefined, this.injector)
      .subscribe((mandate) => {
        if (mandate) {
          this.done('saved', mandate);
        }
      });
  }

  protected revoke(mandate: DirectDebitMandate): void {
    this.confirm('treasury.mandates.revoke', { name: mandate.company.name }).subscribe(() =>
      this.actions.run('revoke', this.api.revokeDirectDebitMandate(mandate.id), () =>
        this.done('revoked', mandate),
      ),
    );
  }

  private done(message: string, mandate: DirectDebitMandate): void {
    this.mandates.reload();
    this.toasts.success(
      this.translate.instant(`treasury.mandates.${message}`, { name: mandate.company.name }),
    );
  }
}
