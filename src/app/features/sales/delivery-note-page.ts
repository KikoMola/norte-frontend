import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { map } from 'rxjs';

import { type DeliveryNote, DeliveryNotesService } from '../../api';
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
import { Icon } from '../../ui/icon/icon';
import { PageHeader } from '../../ui/page-header/page-header';
import { Toasts } from '../../ui/toast/toast';

/** Un albarán de venta, sin precios: qué se entregó, dónde y de qué pedido. */
@Component({
  selector: 'app-delivery-note-page',
  imports: [
    Badge,
    Button,
    Can,
    Description,
    DetailState,
    DocumentSheet,
    Icon,
    PageHeader,
    RouterLink,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if (detail.value(); as note) {
      <app-page-header
        [heading]="'sales.deliveryNotes.heading' | translate: { number: note.number }"
        [back]="'sales.deliveryNotes.title' | translate"
        backLink="/albaranes"
      >
        <app-badge headerBadge [tone]="note.status === 'voided' ? 'neutral' : 'ok'">{{
          'sales.deliveryNotes.state.' + note.status | translate
        }}</app-badge>
        @if (note.status === 'delivered') {
          <button
            *appCan="'sales-order:edit'"
            appButton
            type="button"
            variant="ghost"
            [loading]="actions.busy() === 'void'"
            (click)="annul(note)"
          >
            {{ 'sales.deliveryNotes.void' | translate }}
          </button>
        }
        <button
          appButton
          type="button"
          variant="primary"
          [loading]="actions.busy() === 'pdf'"
          (click)="pdf(note)"
        >
          <app-icon name="lucideDownload" />{{ 'common.pdf' | translate }}
        </button>
      </app-page-header>

      <app-document-sheet
        class="max-w-[960px]"
        [partyLabel]="'sales.deliveryNotes.deliveredTo' | translate"
        [party]="note.customer"
        [lines]="note.lines"
        [notes]="note.notes"
      >
        <p sheetParty class="whitespace-pre-line text-text-2">{{ address(note) }}</p>
        <div appDescription [term]="'sales.deliveryNotes.deliveredOn' | translate" numeric>
          {{ format.date(note.deliveredOn) }}
        </div>
        <div appDescription [term]="'sales.deliveryNotes.order' | translate" numeric>
          <a class="entity" [routerLink]="['/pedidos', note.salesOrder.id]">{{
            note.salesOrder.number
          }}</a>
        </div>
      </app-document-sheet>
    } @else {
      <app-detail-state
        [detail]="detail"
        [heading]="'sales.deliveryNotes.title' | translate"
        backLink="/albaranes"
      />
    }
  `,
})
export class DeliveryNotePage {
  readonly deliveryNoteId = input.required<string>();

  private readonly api = inject(DeliveryNotesService);
  private readonly confirm = injectConfirm();
  private readonly toasts = inject(Toasts);
  private readonly translate = inject(TranslateService);
  protected readonly format = injectFormatter();
  protected readonly actions = new Actions<'pdf' | 'void'>();

  protected readonly detail = new Detail<DeliveryNote>(this.deliveryNoteId, (id) =>
    this.api.getDeliveryNote(id, { observe: 'response', context: handles(404) }),
  );

  protected address({ address }: DeliveryNote): string {
    return [
      address.line1,
      address.line2,
      [address.postalCode, address.city].filter(Boolean).join(' '),
      address.province,
    ]
      .filter(Boolean)
      .join('\n');
  }

  protected pdf(note: DeliveryNote): void {
    this.actions.download('pdf', this.api.getDeliveryNotePdf(note.id));
  }

  protected annul(note: DeliveryNote): void {
    const params = { number: note.number, order: note.salesOrder.number };
    this.confirm('sales.deliveryNotes.void', params).subscribe(() =>
      this.actions.run(
        'void',
        this.api.voidDeliveryNote(note.id, { observe: 'response' }).pipe(map(toLoaded)),
        (voided) => {
          this.detail.loaded.set(voided);
          this.toasts.success(this.translate.instant('sales.deliveryNotes.voided', params));
        },
      ),
    );
  }
}
