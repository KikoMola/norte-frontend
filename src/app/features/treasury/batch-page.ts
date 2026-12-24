import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { map } from 'rxjs';

import { type DirectDebitBatch, type DirectDebitBatchItem, DirectDebitsService } from '../../api';
import { Session } from '../../core/auth/session';
import { injectConfirm } from '../../core/forms/confirm';
import { Actions } from '../../core/http/actions';
import { Detail, type Loaded, toLoaded } from '../../core/http/detail';
import { DetailState } from '../../core/http/detail-state';
import { handles } from '../../core/http/http-context';
import { injectFormatter } from '../../core/i18n/formatter';
import { Badge } from '../../ui/badge/badge';
import { Button } from '../../ui/button/button';
import { DataTable, DataTableCell, type DataTableColumn } from '../../ui/data-table/data-table';
import { type Figure, Figures } from '../../ui/figures/figures';
import { Icon } from '../../ui/icon/icon';
import { PageHeader } from '../../ui/page-header/page-header';
import { Toasts } from '../../ui/toast/toast';

/** Una remesa: se descarga el fichero para el banco, se marca como cobrada y se anotan los recibos devueltos. */
@Component({
  selector: 'app-batch-page',
  imports: [
    Badge,
    Button,
    DataTable,
    DataTableCell,
    DetailState,
    Figures,
    Icon,
    PageHeader,
    RouterLink,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if (detail.value(); as batch) {
      <app-page-header
        [heading]="'treasury.batches.heading' | translate: { number: batch.number }"
        [back]="'treasury.batches.title' | translate"
        backLink="/tesoreria/remesas"
      >
        <app-badge headerBadge [tone]="batch.status === 'settled' ? 'ok' : 'info'">{{
          'treasury.batches.state.' + batch.status | translate
        }}</app-badge>
        @if (batch.status === 'open' && canEdit) {
          <button
            appButton
            type="button"
            variant="ghost"
            [loading]="actions.busy() === 'delete'"
            (click)="remove(batch)"
          >
            <app-icon name="lucideTrash2" />{{ 'common.delete' | translate }}
          </button>
        }
        <button
          appButton
          type="button"
          [loading]="actions.busy() === 'file'"
          (click)="download(batch)"
        >
          <app-icon name="lucideDownload" />{{ 'treasury.batches.file' | translate }}
        </button>
        @if (batch.status === 'open' && canEdit) {
          <button
            appButton
            type="button"
            variant="primary"
            [loading]="actions.busy() === 'settle'"
            (click)="settle(batch)"
          >
            <app-icon name="lucideCheck" />{{ 'treasury.batches.settle' | translate }}
          </button>
        }
      </app-page-header>

      <app-figures class="max-w-[960px]" [figures]="figures()" />

      <app-data-table
        [columns]="columns()"
        [rows]="batch.items"
        [rowId]="rowId"
        [caption]="'treasury.batches.items' | translate"
        [paginated]="false"
      >
        <ng-template appCell="invoice" let-item>
          <a class="num entity whitespace-nowrap" [routerLink]="['/facturas', item.invoice.id]">{{
            item.invoice.number
          }}</a>
        </ng-template>
        <ng-template appCell="state" let-item>
          @if (item.returned) {
            <app-badge tone="err">{{ 'treasury.batches.returnedOne' | translate }}</app-badge>
          } @else if (batch.status === 'settled' && canEdit) {
            <button
              appButton
              size="sm"
              type="button"
              [attr.aria-label]="
                'treasury.batches.returnOf' | translate: { number: item.invoice.number }
              "
              (click)="giveBack(batch, item)"
            >
              {{ 'treasury.batches.return' | translate }}
            </button>
          }
        </ng-template>
      </app-data-table>
    } @else {
      <app-detail-state
        [detail]="detail"
        [heading]="'treasury.batches.title' | translate"
        backLink="/tesoreria/remesas"
      />
    }
  `,
})
export class BatchPage {
  readonly batchId = input.required<string>();

  private readonly api = inject(DirectDebitsService);
  private readonly confirm = injectConfirm();
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  private readonly translate = inject(TranslateService);
  private readonly format = injectFormatter();
  protected readonly canEdit = inject(Session).can('treasury:edit');
  protected readonly actions = new Actions<'file' | 'settle' | 'delete' | 'return'>();
  protected readonly rowId = (item: DirectDebitBatchItem) => item.dueItemId;

  protected readonly detail = new Detail<DirectDebitBatch>(this.batchId, (id) =>
    this.api.getDirectDebitBatch(id, { observe: 'response', context: handles(404) }),
  );

  protected readonly figures = computed<Figure[]>(() => {
    const batch = this.detail.value();
    this.format.language();
    const text = (key: string) => this.translate.instant(`treasury.batches.${key}`) as string;
    return batch
      ? [
          { label: text('total'), value: this.format.money(batch.total) },
          { label: text('items'), value: String(batch.items.length) },
          {
            label: text('chargeDate'),
            value: this.format.date(batch.chargeDate),
            detail: batch.bankAccount.name,
          },
        ]
      : [];
  });

  protected readonly columns = computed<DataTableColumn<DirectDebitBatchItem>[]>(() => [
    { id: 'invoice', header: 'treasury.batches.invoice', value: (item) => item.invoice.number },
    {
      id: 'customer',
      header: 'treasury.batches.customer',
      value: (item) => item.customer.name,
      secondary: true,
    },
    {
      id: 'amount',
      header: 'treasury.batches.amount',
      value: (item) => this.format.money(item.amount),
      numeric: true,
    },
    { id: 'state', header: 'treasury.batches.stateHeading', value: () => '', numeric: true },
  ]);

  protected download(batch: DirectDebitBatch): void {
    this.actions.download('file', this.api.getDirectDebitFile(batch.id));
  }

  protected settle(batch: DirectDebitBatch): void {
    const params = { number: batch.number, date: this.format.date(batch.chargeDate) };
    this.confirm('treasury.batches.settle', params, { danger: false }).subscribe(() =>
      this.actions.run(
        'settle',
        this.api
          .settleDirectDebitBatch(
            batch.id,
            { 'Idempotency-Key': crypto.randomUUID() },
            { observe: 'response' },
          )
          .pipe(map(toLoaded)),
        (settled) => this.update(settled, 'treasury.batches.settled'),
      ),
    );
  }

  protected giveBack(batch: DirectDebitBatch, item: DirectDebitBatchItem): void {
    this.confirm('treasury.batches.return', { number: item.invoice.number }).subscribe(() =>
      this.actions.run(
        'return',
        this.api
          .returnDirectDebit(batch.id, item.dueItemId, { observe: 'response' })
          .pipe(map(toLoaded)),
        (updated) => this.update(updated, 'treasury.batches.returnDone'),
      ),
    );
  }

  protected remove(batch: DirectDebitBatch): void {
    const params = { number: batch.number };
    this.confirm('treasury.batches.delete', params).subscribe(() =>
      this.actions.run('delete', this.api.deleteDirectDebitBatch(batch.id), () => {
        this.toasts.success(this.translate.instant('treasury.batches.deleted', params));
        void this.router.navigate(['/tesoreria/remesas']);
      }),
    );
  }

  private update(loaded: Loaded<DirectDebitBatch>, message: string): void {
    this.detail.loaded.set(loaded);
    this.toasts.success(this.translate.instant(message, { number: loaded.value.number }));
  }
}
