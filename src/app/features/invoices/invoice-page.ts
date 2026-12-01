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
import { rxResource, takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { map } from 'rxjs';

import { type InvoicePayment, InvoicesService } from '../../api';
import { Can } from '../../core/auth/can';
import { Session } from '../../core/auth/session';
import { handles, toProblem } from '../../core/http/http-context';
import { I18n } from '../../core/i18n/i18n';
import { formatDate, formatMoney, formatPercent } from '../../core/i18n/format';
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
import { Totals } from '../../ui/totals/totals';
import { InvoiceEditor } from './invoice-editor';
import { type InvoiceUpdate, PaymentDialog, SendInvoiceDialog } from './invoice-dialogs';
import { STATE_TONES, invoiceState, totalsRows } from './invoice-format';

/**
 * Una factura (paso 1.19). Si es un borrador, abre el editor. Si está emitida, enseña lo que ya no cambia (número,
 * cliente, líneas, desglose) y lo que sí: cobros, vencimientos y el registro de eventos; con acciones para descargar
 * el PDF, enviarla por correo y registrar o deshacer cobros.
 */
@Component({
  selector: 'app-invoice-page',
  imports: [
    Alert,
    Badge,
    Button,
    Can,
    Description,
    DescriptionList,
    Icon,
    InvoiceEditor,
    Menu,
    MenuItem,
    MenuTrigger,
    PageHeader,
    Panel,
    RouterLink,
    Totals,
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
          [breadcrumb]="'invoices.list.title' | translate"
        >
          <app-badge [tone]="tones[state]">{{ 'invoices.state.' + state | translate }}</app-badge>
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

        <div class="flex flex-col gap-6">
          @if (invoice.overdue) {
            <app-alert tone="err" [heading]="'invoices.view.overdueTitle' | translate">
              {{
                'invoices.view.overdue' | translate: { amount: money(invoice.totals.outstanding) }
              }}
            </app-alert>
          }

          <div class="grid grid-cols-2 items-start gap-6 max-[900px]:grid-cols-1">
            <app-panel [heading]="'invoices.view.customer' | translate">
              <dl appDescriptionList>
                <div appDescription [term]="'invoices.view.name' | translate">
                  {{ invoice.customer.name }}
                </div>
                <div appDescription [term]="'invoices.view.taxId' | translate" numeric>
                  {{ invoice.customer.taxId }}
                </div>
                <div
                  appDescription
                  [term]="'invoices.view.email' | translate"
                  [empty]="!invoice.customer.email"
                >
                  {{ invoice.customer.email }}
                </div>
              </dl>
            </app-panel>
            <app-panel [heading]="'invoices.view.data' | translate">
              <dl appDescriptionList>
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
                <div
                  appDescription
                  [term]="'invoices.view.dueDates' | translate"
                  [empty]="!invoice.dueDates.length"
                >
                  <ul class="num">
                    @for (due of invoice.dueDates; track due.date) {
                      <li>{{ date(due.date) }} · {{ money(due.amount) }}</li>
                    }
                  </ul>
                </div>
              </dl>
            </app-panel>
          </div>

          <app-panel [heading]="'invoices.view.lines' | translate" flush>
            <!-- En el móvil la tabla se desplaza: la zona se alcanza con el teclado para poder moverla con las flechas. -->
            <div
              class="overflow-x-auto focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
              tabindex="0"
              role="region"
              [attr.aria-label]="'invoices.view.lines' | translate"
            >
              <table class="w-full text-body">
                <caption class="sr-only">
                  {{
                    'invoices.view.lines' | translate
                  }}
                </caption>
                <thead class="text-left text-small text-text-2">
                  <tr class="border-b border-border">
                    <th scope="col" class="px-5 py-2.5 font-medium">
                      {{ 'ui.lines.description' | translate }}
                    </th>
                    <th scope="col" class="px-3 py-2.5 text-right font-medium">
                      {{ 'ui.lines.quantity' | translate }}
                    </th>
                    <th scope="col" class="px-3 py-2.5 text-right font-medium">
                      {{ 'ui.lines.unitPrice' | translate }}
                    </th>
                    <th scope="col" class="px-3 py-2.5 text-right font-medium">
                      {{ 'ui.lines.discount' | translate }}
                    </th>
                    <th scope="col" class="px-3 py-2.5 text-right font-medium">
                      {{ 'ui.lines.vat' | translate }}
                    </th>
                    <th scope="col" class="px-5 py-2.5 text-right font-medium">
                      {{ 'ui.lines.base' | translate }}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  @for (line of invoice.lines; track $index) {
                    <tr class="border-b border-border last:border-0">
                      <td class="whitespace-pre-line px-5 py-2.5">{{ line.description }}</td>
                      <td class="num px-3 py-2.5 text-right">
                        {{ number(line.quantity) }} {{ 'invoices.units.' + line.unit | translate }}
                      </td>
                      <td class="num px-3 py-2.5 text-right">{{ money(line.unitPrice) }}</td>
                      <td class="num px-3 py-2.5 text-right">
                        {{ line.discount ? percent(line.discount) : '—' }}
                      </td>
                      <td class="num px-3 py-2.5 text-right">{{ percent(line.vatRate) }}</td>
                      <td class="num px-5 py-2.5 text-right">{{ money(line.base) }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            <div class="border-t border-border px-5 py-4">
              <app-totals
                [rows]="totals()"
                [totalLabel]="'invoices.totals.total' | translate"
                [total]="money(invoice.totals.total)"
              />
            </div>
          </app-panel>

          <div class="grid grid-cols-2 items-start gap-6 max-[900px]:grid-cols-1">
            <app-panel [heading]="'invoices.view.payments' | translate">
              <dl appDescriptionList class="mb-4">
                <div appDescription [term]="'invoices.view.paid' | translate" numeric>
                  {{ money(invoice.totals.paid) }}
                </div>
                <div appDescription [term]="'invoices.view.outstanding' | translate" numeric>
                  {{ money(invoice.totals.outstanding) }}
                </div>
              </dl>
              @if (invoice.payments.length) {
                <ul class="flex flex-col divide-y divide-border">
                  @for (payment of invoice.payments; track payment.id) {
                    <li class="flex items-center justify-between gap-3 py-2">
                      <span class="num"
                        >{{ date(payment.paidOn) }} · {{ money(payment.amount) }}</span
                      >
                      @if (payment.note) {
                        <span class="flex-1 truncate text-small text-text-2">{{
                          payment.note
                        }}</span>
                      }
                      <ng-container *appCan="'invoice:collect'">
                        <button
                          appButton
                          type="button"
                          variant="ghost"
                          size="sm"
                          iconOnly
                          [appMenuTrigger]="paymentMenu"
                          [attr.aria-label]="
                            'invoices.view.paymentActions'
                              | translate: { amount: money(payment.amount) }
                          "
                        >
                          <app-icon name="lucideEllipsis" />
                        </button>
                        <ng-template #paymentMenu>
                          <app-menu>
                            <button appMenuItem type="button" (click)="removePayment(payment)">
                              <app-icon name="lucideTrash2" />{{
                                'invoices.view.removePayment' | translate
                              }}
                            </button>
                          </app-menu>
                        </ng-template>
                      </ng-container>
                    </li>
                  }
                </ul>
              } @else {
                <p class="text-text-2">{{ 'invoices.view.noPayments' | translate }}</p>
              }
            </app-panel>

            <app-panel [heading]="'invoices.view.events' | translate">
              <ol class="flex flex-col gap-2.5">
                @for (event of events(); track $index) {
                  <li class="flex flex-col">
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
                <p class="mt-4 break-all text-small text-text-2">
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
  private readonly language = toSignal(this.translate.stream('invoices.view.pdf'));
  protected readonly tones = STATE_TONES;
  protected readonly stateOf = invoiceState;

  protected readonly resource = rxResource({
    params: () => this.invoiceId(),
    stream: ({ params }) =>
      this.api
        .getInvoice(params, { observe: 'response', context: handles(404) })
        .pipe(
          map((response): InvoiceUpdate => ({
            invoice: response.body!,
            etag: response.headers.get('ETag') ?? '',
          })),
        ),
  });
  /** Lo cargado, sustituido por lo que devuelve cada acción (enviar, cobrar…) sin volver a pedirlo. */
  protected readonly loaded = linkedSignal(() =>
    this.resource.hasValue() ? this.resource.value() : undefined,
  );
  protected readonly notFound = computed(() => toProblem(this.resource.error())?.status === 404);
  protected readonly downloading = signal(false);

  protected readonly totals = computed(() => {
    this.language();
    const current = this.loaded();
    return current
      ? totalsRows(
          current.invoice,
          (key, params) => this.translate.instant(key, params),
          this.i18n.current(),
        )
      : [];
  });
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
  protected percent(value: string): string {
    return formatPercent(value, this.i18n.current());
  }
  protected number(value: string): string {
    return new Intl.NumberFormat(this.i18n.current(), { maximumFractionDigits: 4 }).format(
      Number(value),
    );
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
    this.dialogs
      .open<unknown, InvoiceUpdate>(PaymentDialog, current.invoice, this.injector)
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
