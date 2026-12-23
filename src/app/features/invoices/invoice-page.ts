import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { map } from 'rxjs';

import { type InvoicePayment, InvoicesService } from '../../api';
import { Can } from '../../core/auth/can';
import { Session } from '../../core/auth/session';
import { Settlement } from '../../core/documents/settlement';
import { DocumentSheet } from '../../core/documents/document-sheet';
import { PaymentDialog, type PaymentRequest } from '../../core/documents/payment-dialog';
import { handles, toProblem } from '../../core/http/http-context';
import { I18n } from '../../core/i18n/i18n';
import { formatDate, formatMoney } from '../../core/i18n/format';
import { Alert } from '../../ui/alert/alert';
import { Badge } from '../../ui/badge/badge';
import { Button } from '../../ui/button/button';
import { Description } from '../../ui/description-list/description-list';
import { Dialogs } from '../../ui/dialog/dialog';
import { Icon } from '../../ui/icon/icon';
import { PageHeader } from '../../ui/page-header/page-header';
import { Panel } from '../../ui/panel/panel';
import { Toasts } from '../../ui/toast/toast';
import { InvoiceEditor } from './invoice-editor';
import { type InvoiceUpdate, SendInvoiceDialog, toUpdate } from './invoice-dialogs';
import { STATE_TONES, invoiceState } from './invoice-format';

/**
 * Una factura (paso 1.19). Si es un borrador, abre el editor. Si está emitida, enseña a la izquierda el documento,
 * que ya no cambia (cliente, líneas, desglose), y a la derecha lo que sí: cuánto queda por cobrar, los cobros y el
 * registro de eventos; con acciones para descargar el PDF, enviarla por correo y registrar o deshacer cobros.
 */
@Component({
  selector: 'app-invoice-page',
  imports: [
    Alert,
    Badge,
    Button,
    Can,
    Description,
    DocumentSheet,
    Icon,
    InvoiceEditor,
    PageHeader,
    Panel,
    RouterLink,
    Settlement,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if (loaded(); as current) {
      @let invoice = current.invoice;
      @if (invoice.status === 'draft') {
        <app-invoice-editor
          [invoice]="invoice"
          [etag]="current.etag"
          (issued)="loaded.set($event)"
        />
      } @else {
        @let state = stateOf(invoice);
        <app-page-header
          [heading]="'invoices.view.title' | translate: { number: invoice.number }"
          [back]="'invoices.list.title' | translate"
          backLink="/facturas"
        >
          <app-badge headerBadge [tone]="tones[state]">{{
            'invoices.state.' + state | translate
          }}</app-badge>
          <button appButton type="button" [loading]="downloading()" (click)="download()">
            <app-icon name="lucideDownload" />{{ 'invoices.view.pdf' | translate }}
          </button>
          <button *appCan="'invoice:send'" appButton type="button" (click)="send()">
            <app-icon name="lucideSend" />{{ 'invoices.view.send' | translate }}
          </button>
          @if (invoice.paymentStatus !== 'paid') {
            <button
              *appCan="'invoice:collect'"
              appButton
              type="button"
              variant="primary"
              (click)="collect()"
            >
              <app-icon name="lucideBanknote" />{{ 'invoices.view.collect' | translate }}
            </button>
          }
        </app-page-header>

        @if (invoice.overdue) {
          <app-alert tone="err" [heading]="'invoices.view.overdueTitle' | translate">
            {{ 'invoices.view.overdue' | translate: { amount: money(invoice.totals.outstanding) } }}
          </app-alert>
        }

        <div
          class="grid grid-cols-[minmax(0,1fr)_320px] items-start gap-x-12 gap-y-10 max-[1160px]:grid-cols-1"
        >
          <app-document-sheet
            [partyLabel]="'invoices.view.customer' | translate"
            [party]="invoice.customer"
            [lines]="invoice.lines"
            [taxes]="invoice.taxes"
            [totals]="invoice.totals"
            [notes]="invoice.notes"
          >
            <p sheetParty class="num text-text-2">
              {{ 'invoices.view.taxId' | translate }} {{ invoice.customer.taxId }}
            </p>
            @if (invoice.customer.email; as email) {
              <p sheetParty class="wrap-anywhere text-text-2">{{ email }}</p>
            }
            <div appDescription [term]="'invoices.view.issueDate' | translate" numeric>
              {{ date(invoice.issueDate) }}
            </div>
            <div
              appDescription
              [term]="'invoices.view.paymentMethod' | translate"
              [empty]="!invoice.paymentMethodName"
            >
              {{ invoice.paymentMethodName }}
            </div>
          </app-document-sheet>

          <div class="flex min-w-0 flex-col gap-10">
            <app-settlement
              direction="receivable"
              [totals]="invoice.totals"
              [dues]="invoice.dueDates"
              [payments]="invoice.payments"
              [overdue]="invoice.overdue"
              [removable]="session.can('invoice:collect')"
              (remove)="removePayment($event)"
            />

            <app-panel [heading]="'invoices.view.events' | translate">
              <ol class="flex flex-col gap-3">
                @for (event of events(); track $index) {
                  <li class="flex flex-col wrap-anywhere">
                    <span>
                      {{
                        'invoices.events.' + event.kind
                          | translate: { detail: eventDetail(event.kind, event.detail) }
                      }}
                    </span>
                    <span class="text-small text-text-2">
                      {{ dateTime(event.occurredAt) }}
                      @if (event.actor) {
                        · {{ event.actor.name }}
                      }
                    </span>
                  </li>
                }
              </ol>
              @if (invoice.hash) {
                <p class="mt-4 text-small break-all text-text-2">
                  {{ 'invoices.view.hash' | translate }} <span class="num">{{ invoice.hash }}</span>
                </p>
              }
            </app-panel>
          </div>
        </div>
      }
    } @else if (resource.error()) {
      <app-page-header [heading]="'invoices.list.title' | translate" />
      <app-alert tone="err" [heading]="'invoices.view.loadErrorTitle' | translate">
        {{ (notFound() ? 'invoices.view.notFound' : 'invoices.view.loadError') | translate }}
        <a alertActions appButton size="sm" routerLink="/facturas">{{
          'invoices.view.back' | translate
        }}</a>
      </app-alert>
    } @else {
      <p class="sr-only" role="status">{{ 'invoices.view.loading' | translate }}</p>
    }
  `,
})
export class InvoicePage {
  readonly invoiceId = input.required<string>();

  protected readonly session = inject(Session);
  private readonly api = inject(InvoicesService);
  private readonly dialogs = inject(Dialogs);
  private readonly toasts = inject(Toasts);
  private readonly translate = inject(TranslateService);
  private readonly i18n = inject(I18n);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  protected readonly tones = STATE_TONES;
  protected readonly stateOf = invoiceState;

  protected readonly resource = rxResource({
    params: () => this.invoiceId(),
    stream: ({ params }) =>
      this.api
        .getInvoice(params, { observe: 'response', context: handles(404) })
        .pipe(map(toUpdate)),
  });
  /** Lo cargado, sustituido por lo que devuelve cada acción (enviar, cobrar…) sin volver a pedirlo. */
  protected readonly loaded = linkedSignal(() =>
    this.resource.hasValue() ? this.resource.value() : undefined,
  );
  protected readonly notFound = computed(() => toProblem(this.resource.error())?.status === 404);
  protected readonly downloading = signal(false);

  /** Del más reciente al más antiguo. */
  protected readonly events = computed(() => [...(this.loaded()?.invoice.events ?? [])].reverse());

  protected money(value: { amount: string; currency: string }): string {
    return formatMoney(value, this.i18n.current());
  }
  protected date(value: string): string {
    return formatDate(value, this.i18n.current());
  }
  protected dateTime(value: string): string {
    return new Intl.DateTimeFormat(this.i18n.current(), {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(value));
  }
  protected eventDetail(kind: string, detail: string | null | undefined): string {
    if (!detail) {
      return '';
    }
    return kind === 'payment' || kind === 'payment_removed'
      ? this.money({ amount: detail, currency: 'EUR' })
      : detail;
  }

  /** El PDF se pide como enlace firmado de pocos minutos y se abre en otra pestaña. */
  protected download(): void {
    const current = this.loaded();
    if (!current || this.downloading()) {
      return;
    }
    this.downloading.set(true);
    this.api
      .getInvoicePdf(current.invoice.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (link) => {
          this.downloading.set(false);
          this.document.defaultView?.open(link.url, '_blank', 'noopener');
        },
        error: () => this.downloading.set(false),
      });
  }

  protected send(): void {
    const current = this.loaded();
    if (!current) {
      return;
    }
    this.dialogs
      .open<unknown, InvoiceUpdate>(SendInvoiceDialog, current.invoice, this.injector)
      .subscribe((update) => {
        if (update) {
          this.loaded.set(update);
          this.toasts.success(
            this.translate.instant('invoices.send.done', { number: update.invoice.number }),
          );
        }
      });
  }

  protected collect(): void {
    const current = this.loaded();
    if (!current) {
      return;
    }
    const { id, totals, paymentMethodId } = current.invoice;
    const request: PaymentRequest<InvoiceUpdate> = {
      direction: 'receivable',
      outstanding: totals.outstanding,
      paymentMethodId,
      submit: (input, key) =>
        this.api
          .collectInvoice(
            id,
            input,
            { 'Idempotency-Key': key },
            { observe: 'response', context: handles(409, 422) },
          )
          .pipe(map(toUpdate)),
    };
    this.dialogs
      .open<unknown, InvoiceUpdate>(PaymentDialog, request, this.injector)
      .subscribe((update) => {
        if (update) {
          this.loaded.set(update);
          this.toasts.success(this.translate.instant('invoices.payment.done'));
        }
      });
  }

  protected removePayment(payment: InvoicePayment): void {
    const current = this.loaded();
    if (!current) {
      return;
    }
    this.api
      .removeInvoicePayment(current.invoice.id, payment.id, { observe: 'response' })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((response) => {
        this.loaded.set({ invoice: response.body!, etag: response.headers.get('ETag') ?? '' });
        this.toasts.success(this.translate.instant('invoices.view.paymentRemoved'));
      });
  }
}
