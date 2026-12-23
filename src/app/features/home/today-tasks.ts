import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { map } from 'rxjs';

import { type Activity, ActivitiesService } from '../../api';
import { Session } from '../../core/auth/session';
import { handles } from '../../core/http/http-context';
import { I18n } from '../../core/i18n/i18n';
import { Checkbox } from '../../ui/checkbox/checkbox';
import { Panel } from '../../ui/panel/panel';

const pad = (value: number) => String(value).padStart(2, '0');
const today = () => {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

/**
 * «Tus tareas de hoy» en el inicio (paso 2.7): las actividades pendientes del usuario hasta hoy, con las atrasadas
 * primero, y una casilla para darlas por hechas sin salir del inicio.
 */
@Component({
  selector: 'app-today-tasks',
  imports: [Checkbox, Panel, RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <section [attr.aria-label]="'home.today' | translate">
      <app-panel [heading]="'home.today' | translate">
        @if (tasks.hasValue()) {
          @if (tasks.value().length === 0) {
            <p class="text-text-2">{{ 'home.todayEmpty' | translate }}</p>
          } @else {
            <ul class="flex flex-col divide-y divide-border">
              @for (task of tasks.value(); track task.id) {
                <li class="flex items-start gap-1 py-1.5">
                  <app-checkbox
                    class="-ml-2 w-9 justify-center"
                    [checked]="done().has(task.id)"
                    [disabled]="!canEdit"
                    [attr.aria-label]="'home.todayMark' | translate: { subject: task.subject }"
                    (checkedChange)="complete(task)"
                  />
                  <span class="flex min-w-0 flex-col gap-0.5 py-2">
                    <a
                      class="entity"
                      [class.line-through]="done().has(task.id)"
                      [routerLink]="['/actividades', task.id]"
                      >{{ task.subject }}</a
                    >
                    @if (task.companyName) {
                      <span class="truncate text-small text-text-2">{{ task.companyName }}</span>
                    }
                    <span
                      class="num text-small"
                      [class.text-err]="overdue(task)"
                      [class.text-text-2]="!overdue(task)"
                    >
                      {{ when(task) }}
                      @if (overdue(task)) {
                        · {{ 'home.todayOverdue' | translate }}
                      }
                    </span>
                  </span>
                </li>
              }
            </ul>
          }
        }
        <p panelFooter class="pt-4 text-small">
          <a class="font-medium" routerLink="/actividades">{{ 'home.todayAll' | translate }}</a>
        </p>
      </app-panel>
    </section>
  `,
})
export class TodayTasks {
  private readonly api = inject(ActivitiesService);
  private readonly session = inject(Session);
  private readonly i18n = inject(I18n);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly canEdit = this.session.can('activity:edit');
  protected readonly done = signal(new Set<string>());

  protected readonly tasks = rxResource({
    params: () => this.session.user()?.id,
    stream: ({ params }) =>
      this.api
        .listActivities({ status: 'pending', ownerId: params, dueTo: today(), limit: 20 })
        .pipe(map((page) => page.items)),
  });

  protected when(task: Activity): string {
    const due = new Date(task.dueAt);
    const isToday =
      task.dueAt &&
      today() === `${due.getFullYear()}-${pad(due.getMonth() + 1)}-${pad(due.getDate())}`;
    return new Intl.DateTimeFormat(
      this.i18n.current(),
      isToday ? { timeStyle: 'short' } : { dateStyle: 'medium', timeStyle: 'short' },
    ).format(due);
  }

  protected overdue(task: Activity): boolean {
    return new Date(task.dueAt).getTime() < Date.now();
  }

  /** Se tacha al momento; si el servidor no lo acepta, vuelve a estar pendiente. */
  protected complete(task: Activity): void {
    if (this.done().has(task.id)) {
      return;
    }
    this.done.update((set) => new Set(set).add(task.id));
    this.api
      .completeActivity(task.id, { 'If-Match': `"${task.version}"` }, { context: handles(412) })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        error: () => {
          this.done.update((set) => {
            const next = new Set(set);
            next.delete(task.id);
            return next;
          });
          this.tasks.reload();
        },
      });
  }
}
