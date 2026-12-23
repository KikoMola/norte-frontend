import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { map } from 'rxjs';

import { type GoodsReceipt, GoodsReceiptsService } from '../../api';
import { Can } from '../../core/auth/can';
import { DocumentSheet } from '../../core/documents/document-sheet';
import { injectConfirm } from '../../core/forms/confirm';
import { Actions } from '../../core/http/actions';
import { Detail, toLoaded } from '../../core/http/detail';
import { DetailState } from '../../core/http/detail-state';
import { handles } from '../../core/http/http-context';
import { injectFormatter } from '../../core/i18n/formatter';
import { Badge } from '../../ui/badge/badge';
import { Button } from '../../ui/button/button';
import { Description } from '../../ui/description-list/description-list';
import { PageHeader } from '../../ui/page-header/page-header';
import { Toasts } from '../../ui/toast/toast';

/** Una recepción de mercancía: qué llegó, cuándo y de qué pedido. */
@Component({
  selector: 'app-goods-receipt-page',
  imports: [
    Badge,
    Button,
    Can,
    Description,
    DetailState,
    DocumentSheet,
    PageHeader,
    RouterLink,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if (detail.value(); as receipt) {
      <app-page-header
        [heading]="'purchasing.receipts.heading' | translate: { number: receipt.number }"
        [back]="'purchasing.receipts.title' | translate"
        backLink="/recepciones"
      >
        <app-badge headerBadge [tone]="receipt.status === 'voided' ? 'neutral' : 'ok'">{{
          'purchasing.receipts.state.' + receipt.status | translate
        }}</app-badge>
        @if (receipt.status === 'received') {
          <button
            *appCan="'purchase-order:edit'"
            appButton
            type="button"
            [loading]="actions.busy() === 'void'"
            (click)="annul(receipt)"
          >
            {{ 'purchasing.receipts.void' | translate }}
          </button>
        }
      </app-page-header>

      <app-document-sheet
        class="max-w-[960px]"
        [partyLabel]="'purchasing.receipts.receivedFrom' | translate"
        [party]="receipt.supplier"
        [lines]="receipt.lines"
        [notes]="receipt.notes"
      >
        <div appDescription [term]="'purchasing.receipts.receivedOn' | translate" numeric>
          {{ format.date(receipt.receivedOn) }}
        </div>
        @if (receipt.supplierReference) {
          <div appDescription [term]="'purchasing.receipts.supplierReference' | translate">
            {{ receipt.supplierReference }}
          </div>
        }
        <div appDescription [term]="'purchasing.receipts.order' | translate" numeric>
          <a class="entity" [routerLink]="['/pedidos-a-proveedor', receipt.purchaseOrder.id]">{{
            receipt.purchaseOrder.number
          }}</a>
        </div>
      </app-document-sheet>
    } @else {
      <app-detail-state
        [detail]="detail"
        [heading]="'purchasing.receipts.title' | translate"
        backLink="/recepciones"
      />
    }
  `,
})
export class GoodsReceiptPage {
  readonly goodsReceiptId = input.required<string>();

  private readonly api = inject(GoodsReceiptsService);
  private readonly confirm = injectConfirm();
  private readonly toasts = inject(Toasts);
  private readonly translate = inject(TranslateService);
  protected readonly format = injectFormatter();
  protected readonly actions = new Actions<'void'>();

  protected readonly detail = new Detail<GoodsReceipt>(this.goodsReceiptId, (id) =>
    this.api.getGoodsReceipt(id, { observe: 'response', context: handles(404) }),
  );

  protected annul(receipt: GoodsReceipt): void {
    const params = { number: receipt.number, order: receipt.purchaseOrder.number };
    this.confirm('purchasing.receipts.void', params).subscribe(() =>
      this.actions.run(
        'void',
        this.api.voidGoodsReceipt(receipt.id, { observe: 'response' }).pipe(map(toLoaded)),
        (voided) => {
          this.detail.loaded.set(voided);
          this.toasts.success(this.translate.instant('purchasing.receipts.voided', params));
        },
      ),
    );
  }
}
