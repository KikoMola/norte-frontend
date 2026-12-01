import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { rxResource, takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, map, of } from 'rxjs';

import {
  type ListOpportunitiesStatus,
  type Opportunity,
  OpportunitiesService,
  UsersService,
} from '../../api';
import { Can } from '../../core/auth/can';
import { Session } from '../../core/auth/session';
import { handles, toProblem } from '../../core/http/http-context';
import { I18n } from '../../core/i18n/i18n';
import { formatDate, formatMoney } from '../../core/i18n/format';
import { Button } from '../../ui/button/button';
import { DataTable, DataTableCell, type DataTableColumn } from '../../ui/data-table/data-table';
import { Dialogs } from '../../ui/dialog/dialog';
import { Icon } from '../../ui/icon/icon';
import { Kanban, KanbanCard, type KanbanColumn, type KanbanMove } from '../../ui/kanban/kanban';
import { PageHeader } from '../../ui/page-header/page-header';
import { Panel } from '../../ui/panel/panel';
import { Search } from '../../ui/search/search';
import { Select, type SelectOption } from '../../ui/select/select';
import { Toasts } from '../../ui/toast/toast';
import { OpportunityCard } from './opportunity-card';
import {
  type OpportunityDialogData,
  type OpportunityUpdate,
  WinOpportunityDialog,
  etagOf,
} from './opportunity-dialogs';

const PAGE_SIZE = 25;
/** Abiertas que se traen para el embudo; cada columna enseña las primeras. */
const BOARD_LIMIT = 100;
const PER_COLUMN = 8;
const SEARCH_DEBOUNCE_MS = 300;
const WON = 'won';

/**
 * Oportunidades (paso 2.6): el embudo kanban del lienzo, con una columna por etapa y otra de ganadas este mes, o una
 * tabla con filtro por estado. Arrastrar (o mover con el teclado) cambia la etapa al momento y, si el servidor no lo
 * acepta, la deja donde estaba; soltarla en «Ganadas» pide confirmación. La vista va en la URL (`?vista=tabla`).
 */
@Component({
  selector: 'app-opportunities-page',
  imports: [
    Button,
    Can,
    DataTable,
    DataTableCell,
    Icon,
    Kanban,
    KanbanCard,
    OpportunityCard,
    PageHeader,
    Panel,
    RouterLink,
    Search,
    Select,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-page-header
      [heading]="'opportunities.list.title' | translate"
      [breadcrumb]="'opportunities.breadcrumb' | translate"
      [description]="summaryText()"
    >
      <div
        class="inline-flex"
        role="group"
        [attr.aria-label]="'opportunities.list.view' | translate"
      >
        <button
          appButton
          type="button"
          class="rounded-r-none"
          [attr.aria-pressed]="!isTable()"
          [variant]="isTable() ? 'secondary' : 'primary'"
          (click)="setView(null)"
        >
          <app-icon name="lucideKanban" />{{ 'opportunities.list.funnel' | translate }}
        </button>
        <button
          appButton
          type="button"
          class="-ml-px rounded-l-none"
          [attr.aria-pressed]="isTable()"
          [variant]="isTable() ? 'primary' : 'secondary'"
          (click)="setView('tabla')"
        >
          <app-icon name="lucideList" />{{ 'opportunities.list.table' | translate }}
        </button>
      </div>
      <a *appCan="'opportunity:edit'" appButton variant="primary" routerLink="nueva">
        <app-icon name="lucidePlus" />{{ 'opportunities.list.new' | translate }}
      </a>
    </app-page-header>

    <div class="flex flex-wrap items-center gap-2">
      <app-search
        class="max-w-[320px] flex-[1_1_240px]"
        [(value)]="searchText"
        [placeholder]="'opportunities.list.search' | translate"
        [label]="'opportunities.list.searchLabel' | translate"
      />
      <app-select
        class="w-56"
        [attr.aria-label]="'opportunities.list.ownerLabel' | translate"
        [options]="ownerOptions()"
        [value]="ownerId()"
        (valueChange)="ownerId.set($any($event))"
      />
      @if (isTable()) {
        <app-select
          class="w-40"
          [attr.aria-label]="'opportunities.list.statusLabel' | translate"
          [options]="statusOptions()"
          [value]="statusFilter()"
          (valueChange)="statusFilter.set($any($event))"
        />
      } @else {
        <span class="ml-auto text-small text-text-2 max-[900px]:hidden">{{
          'opportunities.board.dragHint' | translate
        }}</span>
      }
    </div>

    @if (isTable()) {
      <app-panel flush>
        <app-data-table
          [columns]="columns()"
          [rows]="rows()"
          [rowId]="rowId"
          [status]="tableStatus()"
          [traceId]="tableTraceId()"
          [caption]="'opportunities.list.caption' | translate"
          [hasPrevious]="cursors().length > 1"
          [hasNext]="!!nextCursor()"
          [summary]="'opportunities.list.pageCount' | translate: { count: rows().length }"
          emptyIcon="lucideKanban"
          [emptyTitle]="
            query()
              ? ('opportunities.list.noResultsTitle' | translate: { q: query() })
              : ('opportunities.list.emptyTitle' | translate)
          "
          [emptyBody]="
            (query() ? 'opportunities.list.noResultsBody' : 'opportunities.list.emptyBody')
              | translate
          "
          (next)="goNext()"
          (previous)="goPrevious()"
          (retry)="table.reload()"
        >
          <ng-template appCell="title" let-deal>
            <a class="font-medium text-text" [routerLink]="deal.id">{{ deal.title }}</a>
          </ng-template>
        </app-data-table>
      </app-panel>
    } @else if (boardError()) {
      <div
        class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-err bg-err-bg px-4 py-3"
        role="alert"
      >
        <span>{{ 'opportunities.list.loadError' | translate }}</span>
        <button appButton size="sm" type="button" (click)="reloadBoard()">
          <app-icon name="lucideRefreshCw" />{{ 'opportunities.list.retry' | translate }}
        </button>
      </div>
    } @else {
      <app-kanban
        [columns]="board()"
        [itemId]="rowId"
        [moveLabel]="moveLabel()"
        [movedText]="movedText()"
        [hint]="'opportunities.board.hint' | translate"
        (moved)="move($event)"
        (showMore)="showStage($event)"
      >
        <ng-template appKanbanCard let-deal>
          <app-opportunity-card [opportunity]="deal" />
        </ng-template>
      </app-kanban>
    }
  `,
})
export class OpportunitiesPage {
  protected readonly session = inject(Session);
  private readonly api = inject(OpportunitiesService);
  private readonly router = inject(Router);
  private readonly dialogs = inject(Dialogs);
  private readonly toasts = inject(Toasts);
  private readonly i18n = inject(I18n);
  private readonly translate = inject(TranslateService);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly language = toSignal(this.translate.stream('opportunities.list.title'));

  /** Parámetros de la URL: `?vista=tabla` y `?etapa=<id>` (desde «Ver N más»). */
  readonly vista = input<string>();
  readonly etapa = input<string>();
  protected readonly isTable = computed(() => this.vista() === 'tabla');

  protected readonly searchText = signal('');
  protected readonly query = signal('');
  protected readonly ownerId = signal('');
  protected readonly statusFilter = signal<ListOpportunitiesStatus>('open');
  protected readonly cursors = signal<(string | null)[]>([null]);

  private readonly users = toSignal(
    inject(UsersService)
      .listUsers()
      .pipe(
        map((list) => list.items),
        catchError(() => of([])),
      ),
    { initialValue: [] },
  );

  protected readonly summary = rxResource({
    params: () => ({ ownerId: this.ownerId() }),
    stream: ({ params }) =>
      this.api.getOpportunitySummary({ ownerId: params.ownerId || undefined }),
  });

  private readonly openList = rxResource({
    params: () => ({ q: this.query(), ownerId: this.ownerId(), table: this.isTable() }),
    stream: ({ params }) =>
      params.table
        ? of([])
        : this.api
            .listOpportunities({
              status: 'open',
              q: params.q || undefined,
              ownerId: params.ownerId || undefined,
              limit: BOARD_LIMIT,
            })
            .pipe(map((page) => page.items)),
  });

  private readonly wonList = rxResource({
    params: () => ({ q: this.query(), ownerId: this.ownerId(), table: this.isTable() }),
    stream: ({ params }) =>
      params.table
        ? of([])
        : this.api
            .listOpportunities({
              status: 'won',
              q: params.q || undefined,
              ownerId: params.ownerId || undefined,
              limit: PAGE_SIZE,
            })
            .pipe(map((page) => page.items.filter((deal) => isThisMonth(deal.closedAt)))),
  });

  /** Copia local de las abiertas para mover al momento y deshacer si el servidor falla. */
  private readonly open = linkedSignal(() =>
    this.openList.hasValue() ? this.openList.value() : [],
  );

  protected readonly boardError = computed(() => !!this.openList.error() || !!this.summary.error());

  protected readonly board = computed<KanbanColumn<Opportunity>[]>(() => {
    this.language();
    const language = this.i18n.current();
    const summary = this.summary.value();
    const open = this.open();
    const columns: KanbanColumn<Opportunity>[] = (summary?.stages ?? []).map((stage) => {
      const items = open.filter((deal) => deal.stageId === stage.stageId);
      const hidden = Math.max(stage.count, items.length) - Math.min(items.length, PER_COLUMN);
      return {
        id: stage.stageId,
        title: stage.stageName,
        count: Math.max(stage.count, items.length),
        total: formatMoney(stage.amount, language),
        items: items.slice(0, PER_COLUMN),
        more:
          hidden > 0
            ? (this.translate.instant('opportunities.board.more', { count: hidden }) as string)
            : undefined,
      };
    });
    const won = this.wonList.value() ?? [];
    if (summary) {
      columns.push({
        id: WON,
        title: this.translate.instant('opportunities.board.wonThisMonth') as string,
        count: summary.wonThisMonth.count,
        total: formatMoney(summary.wonThisMonth.amount, language),
        items: won.slice(0, PER_COLUMN),
        tone: 'ok',
        droppable: this.session.can('opportunity:edit'),
      });
    }
    return this.session.can('opportunity:edit')
      ? columns
      : columns.map((column) => ({ ...column, droppable: false }));
  });

  protected readonly summaryText = computed(() => {
    this.language();
    const summary = this.summary.value();
    if (!summary) {
      return '';
    }
    const language = this.i18n.current();
    return this.translate.instant('opportunities.list.summary', {
      count: summary.open.count,
      amount: formatMoney(summary.open.amount, language),
      weighted: formatMoney(summary.open.weightedAmount, language),
    }) as string;
  });

  protected readonly moveLabel = computed(() => {
    this.language();
    return (deal: Opportunity) =>
      this.translate.instant('opportunities.board.move', {
        title: deal.title,
        stage: deal.stageName,
      }) as string;
  });

  protected readonly movedText = computed(() => {
    this.language();
    return (deal: Opportunity, stage: string) =>
      this.translate.instant('opportunities.board.moved', { title: deal.title, stage }) as string;
  });

  protected readonly ownerOptions = computed<SelectOption<string>[]>(() => {
    this.language();
    return [
      { value: '', label: this.translate.instant('opportunities.list.anyOwner') as string },
      ...this.users().map((user) => ({ value: user.id, label: user.name })),
    ];
  });

  protected readonly statusOptions = computed<SelectOption<ListOpportunitiesStatus>[]>(() => {
    this.language();
    return (['open', 'won', 'lost', 'all'] as const).map((value) => ({
      value,
      label: this.translate.instant(`opportunities.status.${value}`) as string,
    }));
  });

  // Vista de tabla.
  protected readonly table = rxResource({
    params: () =>
      this.isTable()
        ? {
            q: this.query(),
            status: this.statusFilter(),
            ownerId: this.ownerId(),
            stageId: this.etapa(),
            cursor: this.cursors().at(-1) ?? undefined,
          }
        : undefined,
    stream: ({ params }) =>
      this.api.listOpportunities({
        q: params.q || undefined,
        status: params.status,
        ownerId: params.ownerId || undefined,
        stageId: params.stageId || undefined,
        cursor: params.cursor,
        limit: PAGE_SIZE,
      }),
  });
  protected readonly rows = computed(() => (this.table.hasValue() ? this.table.value().items : []));
  protected readonly nextCursor = computed(() =>
    this.table.hasValue() ? (this.table.value().pageInfo.nextCursor ?? null) : null,
  );
  protected readonly tableStatus = computed(() =>
    this.table.isLoading() ? 'loading' : this.table.error() ? 'error' : 'ready',
  );
  protected readonly tableTraceId = computed(() => toProblem(this.table.error())?.traceId);
  protected readonly rowId = (deal: Opportunity) => deal.id;

  protected readonly columns = computed<DataTableColumn<Opportunity>[]>(() => {
    this.language();
    const language = this.i18n.current();
    return [
      { id: 'title', header: 'opportunities.list.columns.title', value: (d) => d.title },
      { id: 'company', header: 'opportunities.list.columns.company', value: (d) => d.companyName },
      {
        id: 'stage',
        header: 'opportunities.list.columns.stage',
        value: (d) =>
          d.status === 'open'
            ? d.stageName
            : (this.translate.instant(`opportunities.status.${d.status}`) as string),
      },
      {
        id: 'amount',
        header: 'opportunities.list.columns.amount',
        value: (d) => formatMoney(d.amount, language),
        numeric: true,
      },
      {
        id: 'probability',
        header: 'opportunities.list.columns.probability',
        value: (d) => `${d.probability} %`,
        numeric: true,
      },
      {
        id: 'expectedCloseDate',
        header: 'opportunities.list.columns.expectedCloseDate',
        value: (d) => formatDate(d.expectedCloseDate, language),
        numeric: true,
      },
      { id: 'owner', header: 'opportunities.list.columns.owner', value: (d) => d.ownerName },
    ];
  });

  constructor() {
    effect((onCleanup) => {
      const text = this.searchText().trim();
      const timer = setTimeout(() => this.query.set(text), SEARCH_DEBOUNCE_MS);
      onCleanup(() => clearTimeout(timer));
    });
    effect(() => {
      this.query();
      this.statusFilter();
      this.ownerId();
      this.etapa();
      this.cursors.set([null]);
    });
  }

  protected setView(view: string | null): void {
    void this.router.navigate([], { queryParams: { vista: view, etapa: null } });
  }

  protected showStage(stageId: string): void {
    if (stageId === WON) {
      this.statusFilter.set('won');
      void this.router.navigate([], { queryParams: { vista: 'tabla', etapa: null } });
      return;
    }
    this.statusFilter.set('open');
    void this.router.navigate([], { queryParams: { vista: 'tabla', etapa: stageId } });
  }

  protected reloadBoard(): void {
    this.summary.reload();
    this.openList.reload();
    this.wonList.reload();
  }

  protected move(event: KanbanMove): void {
    const deal = this.open().find((candidate) => candidate.id === event.itemId);
    if (!deal) {
      return;
    }
    if (event.to === WON) {
      this.dialogs
        .open<OpportunityDialogData, OpportunityUpdate>(
          WinOpportunityDialog,
          { opportunity: deal, etag: etagOf(deal) },
          this.injector,
        )
        .subscribe((won) => {
          if (won) {
            this.toasts.success(
              this.translate.instant('opportunities.win.done', {
                title: won.title,
                amount: formatMoney(won.amount, this.i18n.current()),
              }) as string,
            );
            this.reloadBoard();
          }
        });
      return;
    }
    const stageName = this.summary.value()?.stages.find((s) => s.stageId === event.to)?.stageName;
    this.open.update((list) =>
      list.map((candidate) =>
        candidate.id === deal.id
          ? { ...candidate, stageId: event.to, stageName: stageName ?? candidate.stageName }
          : candidate,
      ),
    );
    // Con un movimiento de esta tarjeta en vuelo, se apunta el destino y se envía al terminar, con la versión nueva:
    // pulsar → dos veces seguidas no choca con su propio If-Match.
    if (this.moving.has(deal.id)) {
      this.moving.set(deal.id, event.to);
      return;
    }
    this.moving.set(deal.id, null);
    this.send(deal, event.to);
  }

  /** Destino pendiente de cada tarjeta que se está moviendo (null: ninguno más). */
  private readonly moving = new Map<string, string | null>();

  private send(deal: Opportunity, stageId: string): void {
    this.api
      .moveOpportunity(
        deal.id,
        { stageId },
        { 'If-Match': etagOf(deal) },
        { context: handles(409, 412, 422) },
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (moved) => {
          const next = this.moving.get(deal.id);
          if (next && next !== moved.stageId) {
            this.moving.set(deal.id, null);
            this.send(moved, next);
            return;
          }
          this.moving.delete(deal.id);
          this.open.update((list) => list.map((item) => (item.id === moved.id ? moved : item)));
          this.summary.reload();
        },
        error: () => {
          this.moving.delete(deal.id);
          this.toasts.error(
            this.translate.instant('opportunities.board.moveFailed', {
              title: deal.title,
            }) as string,
          );
          this.reloadBoard();
        },
      });
  }

  protected goNext(): void {
    const next = this.nextCursor();
    if (next) {
      this.cursors.update((cursors) => [...cursors, next]);
    }
  }

  protected goPrevious(): void {
    this.cursors.update((cursors) => (cursors.length > 1 ? cursors.slice(0, -1) : cursors));
  }
}

function isThisMonth(instant: string | null | undefined): boolean {
  if (!instant) {
    return false;
  }
  const date = new Date(instant);
  const now = new Date();
  return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
}
