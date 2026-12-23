import { HttpResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, map, of } from 'rxjs';

import { type Opportunity, OpportunitiesService } from '../../api';
import { Can } from '../../core/auth/can';
import { Session } from '../../core/auth/session';
import { handles, toProblem } from '../../core/http/http-context';
import { I18n } from '../../core/i18n/i18n';
import { formatDate, formatMoney } from '../../core/i18n/format';
import { Badge, type BadgeTone } from '../../ui/badge/badge';
import { Breadcrumbs } from '../../ui/breadcrumbs/breadcrumbs';
import { Button } from '../../ui/button/button';
import { Description, DescriptionList } from '../../ui/description-list/description-list';
import { Dialogs } from '../../ui/dialog/dialog';
import { type Figure, Figures } from '../../ui/figures/figures';
import { Icon } from '../../ui/icon/icon';
import { PageHeader } from '../../ui/page-header/page-header';
import { Panel } from '../../ui/panel/panel';
import { Steps } from '../../ui/steps/steps';
import { Toasts } from '../../ui/toast/toast';
import {
  LoseOpportunityDialog,
  type OpportunityDialogData,
  type OpportunityUpdate,
  WinOpportunityDialog,
  etagOf,
} from './opportunity-dialogs';
import { OpportunityActivities } from './opportunity-activities';
import { OpportunityHistory } from './opportunity-history';

const TONES: Record<Opportunity['status'], BadgeTone> = { open: 'info', won: 'ok', lost: 'err' };

/**
 * Ficha de una oportunidad (paso 2.6): datos, estado y acciones para ganarla, perderla o reabrirla, e historial de
 * cambios. Una cerrada no se edita: se reabre en la etapa en que se cerró.
 */
@Component({
  selector: 'app-opportunity-page',
  imports: [
    Badge,
    Breadcrumbs,
    Button,
    Can,
    Description,
    DescriptionList,
    Figures,
    Icon,
    OpportunityActivities,
    OpportunityHistory,
    PageHeader,
    Panel,
    RouterLink,
    Steps,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if (notFound()) {
      <div class="flex flex-col items-start gap-3" role="alert">
        <p>{{ 'opportunities.detail.notFound' | translate }}</p>
        <a appButton routerLink="/oportunidades">{{ 'opportunities.detail.back' | translate }}</a>
      </div>
    } @else if (opportunity(); as deal) {
      <app-page-header [heading]="deal.title" [floating]="false">
        <app-breadcrumbs
          headerTop
          [label]="'ui.breadcrumb' | translate"
          [items]="[
            { label: 'opportunities.list.title' | translate, link: '/oportunidades' },
            { label: deal.title },
          ]"
        />
        <app-badge headerBadge [tone]="tone()">{{
          'opportunities.status.' + deal.status | translate
        }}</app-badge>
        <p headerMeta class="text-text-2">
          <a [routerLink]="['/empresas', deal.companyId]">{{ deal.companyName }}</a>
        </p>
        <div *appCan="'opportunity:edit'" class="flex flex-wrap items-center gap-2">
          @if (deal.status === 'open') {
            <a appButton [routerLink]="['/oportunidades', deal.id, 'editar']">
              <app-icon name="lucidePencil" />{{ 'opportunities.detail.edit' | translate }}
            </a>
            @if (canQuote()) {
              <a
                appButton
                routerLink="/presupuestos/nuevo"
                [queryParams]="{ oportunidad: deal.id, cliente: deal.companyId }"
              >
                <app-icon name="lucideFileText" />{{ 'opportunities.detail.quote' | translate }}
              </a>
            }
            <button appButton type="button" (click)="lose()">
              <app-icon name="lucideCircleX" />{{ 'opportunities.detail.lose' | translate }}
            </button>
            <button appButton variant="primary" type="button" (click)="win()">
              <app-icon name="lucideTrophy" />{{ 'opportunities.detail.win' | translate }}
            </button>
          } @else {
            <button appButton type="button" [loading]="reopening()" (click)="reopen()">
              <app-icon name="lucideRotateCcw" />{{ 'opportunities.detail.reopen' | translate }}
            </button>
          }
        </div>
      </app-page-header>

      @if (closedText()) {
        <div
          class="rounded-r px-4 py-3"
          [class]="deal.status === 'won' ? 'bg-ok-bg' : 'bg-err-bg'"
          role="status"
        >
          <p class="font-semibold" [class]="deal.status === 'won' ? 'text-ok' : 'text-err'">
            {{ closedText() }}
          </p>
          @if (deal.closeNote) {
            <p>{{ deal.closeNote }}</p>
          }
        </div>
      } @else if (stages().length) {
        <app-steps
          [steps]="stages()"
          [current]="deal.stageId"
          [label]="'opportunities.detail.path' | translate"
        />
      }

      <app-figures class="mt-2 mb-4" [figures]="figures()" />

      <div
        class="grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] items-start gap-x-14 gap-y-10 max-[1100px]:grid-cols-1"
      >
        <div class="flex min-w-0 flex-col gap-10">
          <app-panel [heading]="'opportunities.detail.data' | translate">
            @let none = 'opportunities.detail.none' | translate;
            <dl appDescriptionList>
              <div appDescription [term]="'opportunities.detail.company' | translate">
                <a [routerLink]="['/empresas', deal.companyId]">{{ deal.companyName }}</a>
              </div>
              <div
                appDescription
                [term]="'opportunities.detail.contact' | translate"
                [empty]="!deal.contactName"
                [emptyText]="none"
              >
                {{ deal.contactName }}
              </div>
              <div appDescription [term]="'opportunities.detail.owner' | translate">
                {{ deal.ownerName }}
              </div>
              <div appDescription [term]="'opportunities.detail.stage' | translate">
                {{ deal.stageName }}
              </div>
              <div
                appDescription
                [term]="'opportunities.detail.description' | translate"
                [empty]="!deal.description"
                [emptyText]="none"
              >
                <span class="block max-w-[60ch] whitespace-pre-line">{{ deal.description }}</span>
              </div>
            </dl>
          </app-panel>
          @if (session.can('activity:read')) {
            <app-opportunity-activities [opportunityId]="deal.id" />
          }
        </div>
        <app-panel [heading]="'opportunities.detail.history' | translate">
          <app-opportunity-history [opportunityId]="deal.id" [version]="deal.version" />
        </app-panel>
      </div>
    }
  `,
})
export class OpportunityPage {
  protected readonly session = inject(Session);
  protected readonly canQuote = computed(
    () => this.session.hasModule('sales') && this.session.can('quote:edit'),
  );
  private readonly api = inject(OpportunitiesService);
  private readonly dialogs = inject(Dialogs);
  private readonly toasts = inject(Toasts);
  private readonly translate = inject(TranslateService);
  private readonly i18n = inject(I18n);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);

  readonly opportunityId = input.required<string>();

  protected readonly opportunity = signal<Opportunity | null>(null);
  /** Emite cuando llegan las traducciones (se cargan con la ruta) y en cada cambio de idioma. */
  private readonly language = toSignal(this.translate.stream('opportunities.detail.amount'));
  protected readonly notFound = signal(false);
  protected readonly reopening = signal(false);
  private etag = '';

  protected readonly tone = computed(() => TONES[this.opportunity()?.status ?? 'open']);
  /** Las etapas del embudo del tenant; si no se pueden leer, la ficha se ve sin el recorrido. */
  protected readonly stages = toSignal(
    this.api.listOpportunityStages().pipe(
      map((list) => list.items.map((stage) => ({ id: stage.id, label: stage.name }))),
      catchError(() => of([])),
    ),
    { initialValue: [] },
  );
  protected readonly figures = computed<Figure[]>(() => {
    this.language();
    const deal = this.opportunity();
    if (!deal) {
      return [];
    }
    const language = this.i18n.current();
    const label = (key: string) => this.translate.instant(`opportunities.detail.${key}`) as string;
    return [
      { label: label('amount'), value: formatMoney(deal.amount, language) },
      { label: label('probability'), value: `${deal.probability} %` },
      { label: label('weighted'), value: formatMoney(deal.weightedAmount, language) },
      { label: label('expectedCloseDate'), value: formatDate(deal.expectedCloseDate, language) },
    ];
  });
  protected readonly closedText = computed(() => {
    const deal = this.opportunity();
    if (!deal || deal.status === 'open' || !deal.closedAt) {
      return '';
    }
    const date = formatDate(deal.closedAt.slice(0, 10), this.i18n.current());
    return deal.status === 'won'
      ? (this.translate.instant('opportunities.detail.closedWon', { date }) as string)
      : (this.translate.instant('opportunities.detail.closedLost', {
          date,
          reason: this.translate.instant(`opportunities.lossReasons.${deal.lossReason}`),
        }) as string);
  });

  constructor() {
    effect(() => this.load(this.opportunityId()));
  }

  private load(id: string): void {
    this.api
      .getOpportunity(id, { observe: 'response', context: handles(404) })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => this.apply(response),
        error: (error: unknown) => this.notFound.set(toProblem(error)?.status === 404),
      });
  }

  private apply(response: HttpResponse<Opportunity>): void {
    this.etag = response.headers.get('ETag') ?? '';
    this.opportunity.set(response.body);
  }

  private set(deal: Opportunity): void {
    this.etag = etagOf(deal);
    this.opportunity.set(deal);
  }

  protected win(): void {
    const deal = this.opportunity()!;
    this.dialogs
      .open<OpportunityDialogData, OpportunityUpdate>(
        WinOpportunityDialog,
        { opportunity: deal, etag: this.etag },
        this.injector,
      )
      .subscribe((won) => {
        if (won) {
          this.set(won);
          this.toasts.success(
            this.translate.instant('opportunities.win.done', {
              title: won.title,
              amount: formatMoney(won.amount, this.i18n.current()),
            }) as string,
          );
        }
      });
  }

  protected lose(): void {
    const deal = this.opportunity()!;
    this.dialogs
      .open<OpportunityDialogData, OpportunityUpdate>(
        LoseOpportunityDialog,
        { opportunity: deal, etag: this.etag },
        this.injector,
      )
      .subscribe((lost) => {
        if (lost) {
          this.set(lost);
          this.toasts.success(
            this.translate.instant('opportunities.lose.done', { title: lost.title }) as string,
          );
        }
      });
  }

  protected reopen(): void {
    const deal = this.opportunity()!;
    this.reopening.set(true);
    this.api
      .reopenOpportunity(deal.id, { 'If-Match': this.etag }, { context: handles(409, 412) })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (reopened) => {
          this.reopening.set(false);
          this.set(reopened);
          this.toasts.success(this.translate.instant('opportunities.detail.reopened') as string);
        },
        error: () => {
          this.reopening.set(false);
          this.load(deal.id);
        },
      });
  }
}
