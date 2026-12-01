import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { map } from 'rxjs';

import { type Activity, ActivitiesService } from '../../api';
import { Can } from '../../core/auth/can';
import { I18n } from '../../core/i18n/i18n';
import { Button } from '../../ui/button/button';
import { Icon } from '../../ui/icon/icon';
import { Panel } from '../../ui/panel/panel';

/**
 * Actividades de una oportunidad en su ficha (paso 2.7): las pendientes y las hechas, y el acceso para registrar una
 * llamada o una tarea que ya trae la oportunidad puesta.
 */
@Component({
  selector: 'app-opportunity-activities',
  imports: [Button, Can, Icon, Panel, RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-panel [heading]="'opportunities.detail.activities' | translate">
      <a
        *appCan="'activity:edit'"
        panelActions
        appButton
        size="sm"
        variant="ghost"
        routerLink="/actividades/nueva"
        [queryParams]="{ oportunidad: opportunityId() }"
      >
        <app-icon name="lucidePlus" />{{ 'opportunities.detail.logActivity' | translate }}
      </a>
      @if (activities.hasValue()) {
        @if (activities.value().length === 0) {
          <p class="text-text-2">{{ 'opportunities.detail.activitiesEmpty' | translate }}</p>
        } @else {
          <ul class="flex flex-col divide-y divide-border">
            @for (activity of activities.value(); track activity.id) {
              <li class="flex flex-wrap items-baseline justify-between gap-x-4 py-2.5">
                <a
                  class="font-medium text-text"
                  [class.line-through]="activity.done"
                  [routerLink]="['/actividades', activity.id]"
                  [queryParams]="{ oportunidad: opportunityId() }"
                  >{{ activity.subject }}</a
                >
                <span class="text-small text-text-2 tabular-nums">{{ when(activity) }}</span>
              </li>
            }
          </ul>
        }
      }
    </app-panel>
  `,
})
export class OpportunityActivities {
  private readonly api = inject(ActivitiesService);
  private readonly i18n = inject(I18n);

  readonly opportunityId = input.required<string>();

  protected readonly activities = rxResource({
    params: () => this.opportunityId(),
    stream: ({ params }) =>
      this.api
        .listActivities({ opportunityId: params, status: 'all', limit: 50 })
        .pipe(map((page) => page.items)),
  });

  protected when(activity: Activity): string {
    return new Intl.DateTimeFormat(this.i18n.current(), {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(activity.dueAt));
  }
}
