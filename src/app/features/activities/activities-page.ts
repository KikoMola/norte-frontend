import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { rxResource, takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, map, of } from 'rxjs';

import {
  type Activity,
  ActivitiesService,
  type ListActivitiesStatus,
  UsersService,
} from '../../api';
import { Can } from '../../core/auth/can';
import { Session } from '../../core/auth/session';
import { handles, toProblem } from '../../core/http/http-context';
import { I18n } from '../../core/i18n/i18n';
import { Button } from '../../ui/button/button';
import { Checkbox } from '../../ui/checkbox/checkbox';
import { DataTable, DataTableCell, type DataTableColumn } from '../../ui/data-table/data-table';
import { Icon, type IconName } from '../../ui/icon/icon';
import { PageHeader } from '../../ui/page-header/page-header';
import { Panel } from '../../ui/panel/panel';
import { Select, type SelectOption } from '../../ui/select/select';
import { Toasts } from '../../ui/toast/toast';
import { addDays, formatDay, formatTime, formatWhen, localDate, weekStart } from './activity-time';

const PAGE_SIZE = 25;
const AGENDA_LIMIT = 100;

export const KIND_ICONS: Record<Activity['kind'], IconName> = {
  call: 'lucidePhone',
  meeting: 'lucideUsers',
  task: 'lucideSquareCheck',
  email: 'lucideMail',
};

/**
 * Actividades (paso 2.7), con el estilo del lienzo: una lista con filtros por estado y responsable, o una agenda de la
 * semana con un día por columna. Marcar una como hecha es inmediato y se deshace si el servidor no lo acepta. La vista
 * va en la URL (`?vista=agenda`).
 */
@Component({
  selector: 'app-activities-page',
  imports: [
    Button,
    Can,
    Checkbox,
    DataTable,
    DataTableCell,
    Icon,
    PageHeader,
    Panel,
    RouterLink,
    Select,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-page-header
      [heading]="'activities.list.title' | translate"
      [breadcrumb]="'activities.breadcrumb' | translate"
    >
      <div class="inline-flex" role="group" [attr.aria-label]="'activities.list.view' | translate">
        <button
          appButton
          type="button"
          class="rounded-r-none"
          [attr.aria-pressed]="!isAgenda()"
          [variant]="isAgenda() ? 'secondary' : 'primary'"
          (click)="setView(null)"
        >
          <app-icon name="lucideList" />{{ 'activities.list.list' | translate }}
        </button>
        <button
          appButton
          type="button"
          class="-ml-px rounded-l-none"
          [attr.aria-pressed]="isAgenda()"
          [variant]="isAgenda() ? 'primary' : 'secondary'"
          (click)="setView('agenda')"
        >
          <app-icon name="lucideCalendar" />{{ 'activities.list.agenda' | translate }}
        </button>
      </div>
      <a *appCan="'activity:edit'" appButton variant="primary" routerLink="nueva">
        <app-icon name="lucidePlus" />{{ 'activities.list.new' | translate }}
      </a>
    </app-page-header>

    <div class="flex flex-wrap items-center gap-2">
      <app-select
        class="w-56"
        [attr.aria-label]="'activities.list.ownerLabel' | translate"
        [options]="ownerOptions()"
        [value]="ownerId()"
        (valueChange)="ownerId.set($any($event))"
      />
      @if (isAgenda()) {
        <div class="ml-auto flex items-center gap-1">
          <button
            appButton
            variant="ghost"
            iconOnly
            type="button"
            [attr.aria-label]="'activities.agenda.previous' | translate"
            (click)="shiftWeek(-7)"
          >
            <app-icon name="lucideChevronLeft" />
          </button>
          <button appButton variant="ghost" size="sm" type="button" (click)="week.set(thisWeek)">
            {{ 'activities.agenda.today' | translate }}
          </button>
          <button
            appButton
            variant="ghost"
            iconOnly
            type="button"
            [attr.aria-label]="'activities.agenda.next' | translate"
            (click)="shiftWeek(7)"
          >
            <app-icon name="lucideChevronRight" />
          </button>
        </div>
      } @else {
        <app-select
          class="w-40"
          [attr.aria-label]="'activities.list.statusLabel' | translate"
          [options]="statusOptions()"
          [value]="statusFilter()"
          (valueChange)="statusFilter.set($any($event))"
        />
      }
    </div>

    @if (isAgenda()) {
      <section class="flex flex-col gap-3" [attr.aria-label]="weekLabel()">
        <h2 class="text-h3">{{ weekLabel() }}</h2>
        @if (agenda.error()) {
          <div class="flex items-center gap-3" role="alert">
            <span>{{ 'activities.agenda.loadError' | translate }}</span>
            <button appButton size="sm" type="button" (click)="agenda.reload()">
              {{ 'activities.agenda.retry' | translate }}
            </button>
          </div>
        } @else {
          <ol class="grid grid-cols-7 gap-2 max-[1100px]:grid-cols-1">
            @for (day of days(); track day.date) {
              <li
                class="flex min-h-[160px] flex-col gap-2 rounded-lg border border-border bg-surface p-3"
                [class.border-accent]="day.date === today"
                [attr.aria-label]="day.label"
              >
                <h3
                  class="text-small font-semibold"
                  [class.text-accent-text]="day.date === today"
                  aria-hidden="true"
                >
                  {{ day.label }}
                </h3>
                @for (activity of day.items; track activity.id) {
                  <a
                    class="flex flex-col gap-0.5 rounded-r border border-border bg-bg p-2 text-small hover:border-border-strong"
                    [routerLink]="activity.id"
                  >
                    <span class="flex items-center gap-1.5 text-text-2">
                      <app-icon [name]="kindIcons[activity.kind]" [size]="14" />
                      <span class="tabular-nums">{{ time(activity) }}</span>
                      <span class="sr-only">{{
                        'activities.kinds.' + activity.kind | translate
                      }}</span>
                      @if (activity.done) {
                        <app-icon name="lucideCircleCheck" [size]="14" class="ml-auto text-ok" />
                        <span class="sr-only">{{ 'activities.status.done' | translate }}</span>
                      }
                    </span>
                    <span class="font-medium text-text" [class.line-through]="activity.done">{{
                      activity.subject
                    }}</span>
                    @if (related(activity); as text) {
                      <span class="truncate text-text-2">{{ text }}</span>
                    }
                  </a>
                } @empty {
                  <p class="text-small text-text-3">{{ 'activities.agenda.empty' | translate }}</p>
                }
              </li>
            }
          </ol>
        }
      </section>
    } @else {
      <app-panel flush>
        <app-data-table
          [columns]="columns()"
          [rows]="rows()"
          [rowId]="rowId"
          [status]="tableStatus()"
          [traceId]="tableTraceId()"
          [caption]="'activities.list.caption' | translate"
          [hasPrevious]="cursors().length > 1"
          [hasNext]="!!nextCursor()"
          [summary]="'activities.list.pageCount' | translate: { count: rows().length }"
          emptyIcon="lucideCalendar"
          [emptyTitle]="'activities.list.emptyTitle' | translate"
          [emptyBody]="'activities.list.emptyBody' | translate"
          (next)="goNext()"
          (previous)="goPrevious()"
          (retry)="table.reload()"
        >
          <ng-template appCell="done" let-activity>
            <app-checkbox
              [checked]="activity.done"
              [disabled]="!canEdit"
              [attr.aria-label]="
                (activity.done ? 'activities.done.unmark' : 'activities.done.mark')
                  | translate: { subject: activity.subject }
              "
              (checkedChange)="toggle(activity, $event)"
            />
          </ng-template>
          <ng-template appCell="subject" let-activity>
            <a
              class="font-medium text-text"
              [class.line-through]="activity.done"
              [routerLink]="activity.id"
              >{{ activity.subject }}</a
            >
          </ng-template>
          <ng-template appCell="when" let-activity>
            <span class="tabular-nums" [class.text-err]="overdue(activity)"
              >{{ when(activity) }}
              @if (overdue(activity)) {
                <span>· {{ 'activities.overdue' | translate }}</span>
              }
            </span>
          </ng-template>
        </app-data-table>
      </app-panel>
    }
  `,
})
export class ActivitiesPage {
  private readonly api = inject(ActivitiesService);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  private readonly translate = inject(TranslateService);
  private readonly i18n = inject(I18n);
  private readonly destroyRef = inject(DestroyRef);
  private readonly language = toSignal(this.translate.stream('activities.list.title'));
  protected readonly canEdit = inject(Session).can('activity:edit');
  protected readonly kindIcons = KIND_ICONS;

  /** `?vista=agenda`. */
  readonly vista = input<string>();
  protected readonly isAgenda = computed(() => this.vista() === 'agenda');

  protected readonly today = localDate(new Date());
  protected readonly thisWeek = weekStart(this.today);
  protected readonly week = signal(this.thisWeek);
  protected readonly ownerId = signal('');
  protected readonly statusFilter = signal<ListActivitiesStatus>('pending');
  protected readonly cursors = signal<(string | null)[]>([null]);
  /** Cambios de «hecha» aún no confirmados, para pintarlos al momento. */
  private readonly pendingDone = signal<Record<string, boolean>>({});

  private readonly users = toSignal(
    inject(UsersService)
      .listUsers()
      .pipe(
        map((list) => list.items),
        catchError(() => of([])),
      ),
    { initialValue: [] },
  );

  protected readonly table = rxResource({
    params: () =>
      this.isAgenda()
        ? undefined
        : {
            status: this.statusFilter(),
            ownerId: this.ownerId(),
            cursor: this.cursors().at(-1) ?? undefined,
          },
    stream: ({ params }) =>
      this.api.listActivities({
        status: params.status,
        ownerId: params.ownerId || undefined,
        cursor: params.cursor,
        limit: PAGE_SIZE,
      }),
  });

  protected readonly agenda = rxResource({
    params: () => (this.isAgenda() ? { week: this.week(), ownerId: this.ownerId() } : undefined),
    stream: ({ params }) =>
      this.api
        .listActivities({
          status: 'all',
          ownerId: params.ownerId || undefined,
          dueFrom: params.week,
          dueTo: addDays(params.week, 6),
          limit: AGENDA_LIMIT,
        })
        .pipe(map((page) => page.items)),
  });

  protected readonly rows = computed(() => {
    const overrides = this.pendingDone();
    return (this.table.hasValue() ? this.table.value().items : []).map((activity) =>
      activity.id in overrides ? { ...activity, done: overrides[activity.id]! } : activity,
    );
  });
  protected readonly nextCursor = computed(() =>
    this.table.hasValue() ? (this.table.value().pageInfo.nextCursor ?? null) : null,
  );
  protected readonly tableStatus = computed(() =>
    this.table.isLoading() ? 'loading' : this.table.error() ? 'error' : 'ready',
  );
  protected readonly tableTraceId = computed(() => toProblem(this.table.error())?.traceId);
  protected readonly rowId = (activity: Activity) => activity.id;

  protected readonly days = computed(() => {
    this.language();
    const language = this.i18n.current();
    const items = this.agenda.value() ?? [];
    return Array.from({ length: 7 }, (_, index) => {
      const date = addDays(this.week(), index);
      return {
        date,
        label: formatDay(date, language),
        items: items.filter((activity) => localDate(activity.dueAt) === date),
      };
    });
  });

  protected readonly weekLabel = computed(() => {
    this.language();
    const language = this.i18n.current();
    return this.translate.instant('activities.agenda.week', {
      from: formatDay(this.week(), language),
      to: formatDay(addDays(this.week(), 6), language),
    }) as string;
  });

  protected readonly ownerOptions = computed<SelectOption<string>[]>(() => {
    this.language();
    return [
      { value: '', label: this.translate.instant('activities.list.anyOwner') as string },
      ...this.users().map((user) => ({ value: user.id, label: user.name })),
    ];
  });

  protected readonly statusOptions = computed<SelectOption<ListActivitiesStatus>[]>(() => {
    this.language();
    return (['pending', 'done', 'all'] as const).map((value) => ({
      value,
      label: this.translate.instant(`activities.status.${value}`) as string,
    }));
  });

  protected readonly columns = computed<DataTableColumn<Activity>[]>(() => {
    this.language();
    return [
      { id: 'done', header: 'activities.list.columns.done', value: (a) => String(a.done) },
      { id: 'when', header: 'activities.list.columns.when', value: (a) => this.when(a) },
      {
        id: 'kind',
        header: 'activities.list.columns.kind',
        value: (a) => this.translate.instant(`activities.kinds.${a.kind}`) as string,
      },
      { id: 'subject', header: 'activities.list.columns.subject', value: (a) => a.subject },
      { id: 'related', header: 'activities.list.columns.related', value: (a) => this.related(a) },
      { id: 'owner', header: 'activities.list.columns.owner', value: (a) => a.ownerName },
    ];
  });

  constructor() {
    effect(() => {
      this.statusFilter();
      this.ownerId();
      this.cursors.set([null]);
    });
  }

  protected setView(view: string | null): void {
    void this.router.navigate([], { queryParams: { vista: view } });
  }

  protected shiftWeek(days: number): void {
    this.week.update((week) => addDays(week, days));
  }

  protected when(activity: Activity): string {
    return formatWhen(activity.dueAt, this.i18n.current());
  }

  protected time(activity: Activity): string {
    return formatTime(activity.dueAt, this.i18n.current());
  }

  protected overdue(activity: Activity): boolean {
    return !activity.done && new Date(activity.dueAt).getTime() < Date.now();
  }

  protected related(activity: Activity): string {
    return [activity.companyName, activity.opportunityTitle].filter(Boolean).join(' · ');
  }

  protected toggle(activity: Activity, done: boolean): void {
    this.pendingDone.update((map) => ({ ...map, [activity.id]: done }));
    const etag = `"${activity.version}"`;
    const request = done
      ? this.api.completeActivity(activity.id, { 'If-Match': etag }, { context: handles(412) })
      : this.api.reopenActivity(activity.id, { 'If-Match': etag }, { context: handles(412) });
    const settle = () => {
      this.pendingDone.update((map) => {
        const next = { ...map };
        delete next[activity.id];
        return next;
      });
      this.table.reload();
    };
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: settle,
      error: () => {
        this.toasts.error(this.translate.instant('activities.done.failed') as string);
        settle();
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
