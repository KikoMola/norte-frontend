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
          <!-- El documento, con el mismo orden que el PDF: a quién, cuándo, qué y cuánto. -->
          <article
            class="flex min-w-0 flex-col gap-10 rounded-lg border border-border p-10 max-[700px]:gap-8 max-[700px]:p-5"
          >
            <div class="flex flex-wrap justify-between gap-x-12 gap-y-6">
              <section class="flex min-w-0 flex-col">
                <h2 class="mb-1.5 text-small font-medium text-text-2">
                  {{ 'invoices.view.customer' | translate }}
                </h2>
                <p class="wide text-h2 font-semibold">{{ invoice.customer.name }}</p>
                <p class="num text-text-2">
                  {{ 'invoices.view.taxId' | translate }} {{ invoice.customer.taxId }}
                </p>
                @if (invoice.customer.email) {
                  <p class="wrap-anywhere text-text-2">{{ invoice.customer.email }}</p>
                }
              </section>
              <section class="w-[300px] max-w-full">
                <h2 class="sr-only">{{ 'invoices.view.data' | translate }}</h2>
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
                </dl>
              </section>
            </div>

            <section>
              <h2 class="sr-only">{{ 'invoices.view.lines' | translate }}</h2>
              <!-- En el móvil la tabla se desplaza: la zona se alcanza con el teclado para moverla con las flechas. -->
              <div
                class="overflow-x-auto focus-visible:-outline-offset-2"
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
                    <tr class="border-b border-text">
                      <th scope="col" class="min-w-44 py-2.5 pr-3 font-medium">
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
                      <th scope="col" class="py-2.5 pl-3 text-right font-medium">
                        {{ 'ui.lines.base' | translate }}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (line of invoice.lines; track $index) {
                      <tr class="border-b border-border align-baseline">
                        <td class="py-3 pr-3 whitespace-pre-line">{{ line.description }}</td>
                        <td class="num px-3 py-3 text-right whitespace-nowrap">
                          {{ number(line.quantity) }}
                          {{ 'invoices.units.' + line.unit | translate }}
                        </td>
                        <td class="num px-3 py-3 text-right whitespace-nowrap">
                          {{ money(line.unitPrice) }}
                        </td>
                        <td class="num px-3 py-3 text-right whitespace-nowrap">
                          {{ line.discount ? percent(line.discount) : '—' }}
                        </td>
                        <td class="num px-3 py-3 text-right whitespace-nowrap">
                          {{ percent(line.vatRate) }}
                        </td>
                        <td class="num py-3 pl-3 text-right font-semibold whitespace-nowrap">
                          {{ money(line.base) }}
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
              <app-totals
                class="mt-6"
                [rows]="totals()"
                [totalLabel]="'invoices.totals.total' | translate"
                [total]="money(invoice.totals.total)"
              />
            </section>
          </article>

          <div class="flex min-w-0 flex-col gap-10">
            <app-panel [heading]="'invoices.view.collection' | translate">
              <p class="text-small text-text-2">{{ 'invoices.view.outstanding' | translate }}</p>
              <p class="num wide text-figure font-semibold" [class.text-err]="invoice.overdue">
                {{ money(invoice.totals.outstanding) }}
              </p>
              <!-- La barra repite lo que dice el texto de debajo. -->
              <div class="mt-3 h-1.5 overflow-hidden bg-surface-3" aria-hidden="true">
                <div class="h-full bg-ok" [style.width.%]="collected()"></div>
              </div>
              <p class="num mt-2 text-small text-text-2">
                {{
                  'invoices.view.collectedOf'
                    | translate
                      : { paid: money(invoice.totals.paid), total: money(invoice.totals.total) }
                }}
              </p>
              @if (invoice.dueDates.length) {
                <ul class="num mt-4 flex flex-col gap-1.5">
                  @for (due of invoice.dueDates; track due.date) {
                    <li class="flex items-baseline justify-between gap-4">
                      <span>{{ 'invoices.view.dueOn' | translate: { date: date(due.date) } }}</span>
                      <span>{{ money(due.amount) }}</span>
                    </li>
                  }
                </ul>
              }
            </app-panel>

            <app-panel [heading]="'invoices.view.payments' | translate">
              @if (invoice.payments.length) {
                <ul class="flex flex-col divide-y divide-border">
                  @for (payment of invoice.payments; track payment.id) {
                    <li class="flex items-center gap-3 py-2 first:pt-0">
                      <span class="flex min-w-0 flex-1 flex-col">
                        <span class="num">{{ date(payment.paidOn) }}</span>
                        @if (payment.note) {
                          <span class="text-small wrap-anywhere text-text-2">{{
                            payment.note
                          }}</span>
                        }
                      </span>
                      <span class="num font-semibold">{{ money(payment.amount) }}</span>
                      <ng-container *appCan="'invoice:collect'">
                        <button
                          appButton
                          type="button"
                          variant="ghost"
                          size="sm"
                          iconOnly
                          class="-mr-2"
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
  private readonly language = toSignal(this.translate.stream('invoices.view.pdf'));
  protected readonly tones = STATE_TONES;
  protected readonly stateOf = invoiceState;

  protected readonly resource = rxResource({
    params: () => this.invoiceId(),
    stream: ({ params }) =>
      this.api.getInvoice(params, { observe: 'response', context: handles(404) }).pipe(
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
  /** Parte cobrada, de 0 a 100, para la barra. Solo se pinta: los importes los calcula el servidor. */
  protected readonly collected = computed(() => {
    const totals = this.loaded()?.invoice.totals;
    const total = Number(totals?.total.amount ?? 0);
    return total > 0 ? Math.min(100, (Number(totals?.paid.amount) / total) * 100) : 0;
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
