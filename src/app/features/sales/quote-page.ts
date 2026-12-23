import { HttpResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, Injector, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { type Observable, map } from 'rxjs';

import { type Quote, QuotesService } from '../../api';
import { Can } from '../../core/auth/can';
import { DocumentSheet } from '../../core/documents/document-sheet';
import { SendDialog, type SendRequest } from '../../core/documents/send-dialog';
import { injectConfirm } from '../../core/forms/confirm';
import { Actions } from '../../core/http/actions';
import { Detail, type Loaded, toLoaded } from '../../core/http/detail';
import { DetailState } from '../../core/http/detail-state';
import { handles } from '../../core/http/http-context';
import { injectFormatter } from '../../core/i18n/formatter';
import { Alert } from '../../ui/alert/alert';
import { Badge } from '../../ui/badge/badge';
import { Button } from '../../ui/button/button';
import { Description, DescriptionList } from '../../ui/description-list/description-list';
import { Dialogs } from '../../ui/dialog/dialog';
import { Icon } from '../../ui/icon/icon';
import { Menu, MenuItem, MenuTrigger } from '../../ui/menu/menu';
import { PageHeader } from '../../ui/page-header/page-header';
import { Panel } from '../../ui/panel/panel';
import { Toasts } from '../../ui/toast/toast';
import { RejectQuoteDialog } from './reject-quote-dialog';
import { QUOTE_TONES, quoteState } from './sales-format';

/**
 * Un presupuesto: a la izquierda el documento y a la derecha en qué punto está. La acción principal es siempre el
 * siguiente paso: enviarlo, aceptarlo (que crea el pedido) o ir a ese pedido.
 */
@Component({
  selector: 'app-quote-page',
  imports: [
    Alert,
    Badge,
    Button,
    Can,
    Description,
    DescriptionList,
    DetailState,
    DocumentSheet,
    Icon,
    Menu,
    MenuItem,
    MenuTrigger,
    PageHeader,
    Panel,
    RouterLink,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if (detail.value(); as quote) {
      @let state = stateOf(quote);
      @let open = quote.status === 'draft' || quote.status === 'sent';
      <app-page-header
        [heading]="'sales.quotes.heading' | translate: { number: quote.number }"
        [back]="'sales.quotes.title' | translate"
        backLink="/presupuestos"
      >
        <app-badge headerBadge [tone]="tones[state]">{{
          'sales.quotes.state.' + state | translate
        }}</app-badge>
        <button appButton type="button" [loading]="actions.busy() === 'pdf'" (click)="pdf(quote)">
          <app-icon name="lucideDownload" />{{ 'common.pdf' | translate }}
        </button>
        @if (open) {
          <ng-container *appCan="'quote:edit'">
            <a appButton routerLink="editar">
              <app-icon name="lucidePencil" />{{ 'common.edit' | translate }}
            </a>
            @if (quote.status === 'draft') {
              <button appButton type="button" variant="primary" (click)="send(quote)">
                <app-icon name="lucideSend" />{{ 'sales.quotes.send' | translate }}
              </button>
            } @else {
              <button
                appButton
                type="button"
                variant="primary"
                [loading]="actions.busy() === 'accept'"
                (click)="accept(quote)"
              >
                <app-icon name="lucideCheck" />{{ 'sales.quotes.accept' | translate }}
              </button>
            }
            <button
              appButton
              type="button"
              variant="ghost"
              iconOnly
              [appMenuTrigger]="more"
              [attr.aria-label]="'common.more' | translate"
            >
              <app-icon name="lucideEllipsis" />
            </button>
            <ng-template #more>
              <app-menu>
                @if (quote.status === 'draft') {
                  <button appMenuItem type="button" (click)="accept(quote)">
                    <app-icon name="lucideCheck" />{{ 'sales.quotes.accept' | translate }}
                  </button>
                } @else {
                  <button appMenuItem type="button" (click)="send(quote)">
                    <app-icon name="lucideSend" />{{ 'sales.quotes.sendAgain' | translate }}
                  </button>
                }
                <button appMenuItem type="button" (click)="reject()">
                  <app-icon name="lucideX" />{{ 'sales.quotes.reject' | translate }}
                </button>
                @if (quote.status === 'draft') {
                  <button appMenuItem type="button" (click)="remove(quote)">
                    <app-icon name="lucideTrash2" />{{ 'sales.quotes.delete' | translate }}
                  </button>
                }
              </app-menu>
            </ng-template>
          </ng-container>
        }
        @if (quote.salesOrder; as order) {
          <a appButton variant="primary" [routerLink]="['/pedidos', order.id]">
            <app-icon name="lucideClipboardList" />{{
              'sales.quotes.goToOrder' | translate: { number: order.number }
            }}
          </a>
        }
      </app-page-header>

      @if (quote.expired) {
        <app-alert tone="warn" [heading]="'sales.quotes.expiredTitle' | translate">
          {{ 'sales.quotes.expired' | translate: { date: format.date(quote.validUntil) } }}
        </app-alert>
      }

      <div
        class="grid grid-cols-[minmax(0,1fr)_320px] items-start gap-x-12 gap-y-10 max-[1160px]:grid-cols-1"
      >
        <app-document-sheet
          [partyLabel]="'sales.customer' | translate"
          [party]="quote.customer"
          [lines]="quote.lines"
          [taxes]="quote.taxes"
          [totals]="quote.totals"
          [notes]="quote.notes"
        >
          <div appDescription [term]="'sales.quotes.issueDate' | translate" numeric>
            {{ format.date(quote.issueDate) }}
          </div>
          <div appDescription [term]="'sales.quotes.validUntil' | translate" numeric>
            {{ format.date(quote.validUntil) }}
          </div>
        </app-document-sheet>

        <app-panel [heading]="'sales.quotes.progress' | translate">
          <dl appDescriptionList>
            <div
              appDescription
              [term]="'sales.quotes.sentAt' | translate"
              [empty]="!quote.sentAt"
              [emptyText]="'sales.quotes.notSent' | translate"
            >
              {{ quote.sentAt ? format.dateTime(quote.sentAt) : '' }}
              @if (quote.sentTo) {
                <span class="block text-small text-text-2">{{ quote.sentTo }}</span>
              }
            </div>
            @if (quote.closedAt) {
              <div
                appDescription
                [term]="
                  (quote.status === 'accepted'
                    ? 'sales.quotes.acceptedAt'
                    : 'sales.quotes.rejectedAt'
                  ) | translate
                "
              >
                {{ format.dateTime(quote.closedAt) }}
              </div>
            }
            @if (quote.rejectionReason) {
              <div appDescription [term]="'sales.quotes.reason' | translate">
                {{ quote.rejectionReason }}
              </div>
            }
            @if (quote.opportunityId) {
              <div appDescription [term]="'sales.quotes.opportunity' | translate">
                <a class="entity" [routerLink]="['/oportunidades', quote.opportunityId]">{{
                  'sales.quotes.openOpportunity' | translate
                }}</a>
              </div>
            }
          </dl>
        </app-panel>
      </div>
    } @else {
      <app-detail-state
        [detail]="detail"
        [heading]="'sales.quotes.title' | translate"
        backLink="/presupuestos"
      />
    }
  `,
})
export class QuotePage {
  readonly quoteId = input.required<string>();

  private readonly api = inject(QuotesService);
  private readonly confirm = injectConfirm();
  private readonly dialogs = inject(Dialogs);
  private readonly injector = inject(Injector);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  private readonly translate = inject(TranslateService);
  protected readonly format = injectFormatter();
  protected readonly actions = new Actions<'pdf' | 'accept' | 'delete'>();
  protected readonly tones = QUOTE_TONES;
  protected readonly stateOf = quoteState;

  protected readonly detail = new Detail<Quote>(this.quoteId, (id) =>
    this.api.getQuote(id, { observe: 'response', context: handles(404) }),
  );

  protected pdf(quote: Quote): void {
    this.actions.download('pdf', this.api.getQuotePdf(quote.id));
  }

  protected send(quote: Quote): void {
    const request: SendRequest<Loaded<Quote>> = {
      heading: this.text('sales.quotes.sendTitle', quote),
      companyId: quote.customer.id,
      submit: (input, key) =>
        this.loaded(
          this.api.sendQuote(
            quote.id,
            input,
            { 'Idempotency-Key': key },
            { observe: 'response', context: handles(409, 422) },
          ),
        ),
    };
    this.dialogs
      .open<unknown, Loaded<Quote>>(SendDialog, request, this.injector)
      .subscribe((sent) => sent && this.update(sent, 'sales.quotes.sent'));
  }

  protected accept(quote: Quote): void {
    this.actions.run(
      'accept',
      this.loaded(
        this.api.acceptQuote(
          quote.id,
          { 'If-Match': this.detail.loaded()!.etag },
          { observe: 'response' },
        ),
      ),
      (accepted) => this.update(accepted, 'sales.quotes.accepted'),
    );
  }

  protected reject(): void {
    this.dialogs
      .open<unknown, Loaded<Quote>>(RejectQuoteDialog, this.detail.loaded(), this.injector)
      .subscribe((rejected) => rejected && this.update(rejected, 'sales.quotes.rejected'));
  }

  protected remove(quote: Quote): void {
    this.confirm('sales.quotes.delete', { number: quote.number }).subscribe(() =>
      this.actions.run('delete', this.api.deleteQuote(quote.id), () => {
        this.toasts.success(this.text('sales.quotes.deleted', quote));
        void this.router.navigate(['/presupuestos']);
      }),
    );
  }

  private loaded(request: Observable<HttpResponse<Quote>>): Observable<Loaded<Quote>> {
    return request.pipe(map(toLoaded));
  }

  private update(loaded: Loaded<Quote>, message: string): void {
    this.detail.loaded.set(loaded);
    this.toasts.success(this.text(message, loaded.value));
  }

  private text(key: string, quote: Quote): string {
    return this.translate.instant(key, {
      number: quote.number,
      order: quote.salesOrder?.number,
    }) as string;
  }
}
