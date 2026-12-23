import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { Alert } from '../../ui/alert/alert';
import { Button } from '../../ui/button/button';
import { Icon } from '../../ui/icon/icon';
import { PageHeader } from '../../ui/page-header/page-header';
import type { Detail } from './detail';

/** Lo que enseña una página de detalle mientras no hay datos: que carga, que no existe o que ha fallado. */
@Component({
  selector: 'app-detail-state',
  imports: [Alert, Button, Icon, PageHeader, RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if (detail().failed()) {
      <app-page-header [heading]="heading()" />
      <app-alert
        tone="err"
        [heading]="
          (detail().notFound() ? 'common.notFoundTitle' : 'common.loadErrorTitle') | translate
        "
      >
        {{ (detail().notFound() ? 'common.notFound' : 'common.loadError') | translate }}
        <span alertActions class="flex flex-wrap gap-2">
          @if (!detail().notFound()) {
            <button appButton size="sm" type="button" (click)="detail().reload()">
              <app-icon name="lucideRefreshCw" />{{ 'common.retry' | translate }}
            </button>
          }
          <a appButton size="sm" [routerLink]="backLink()">{{ 'common.back' | translate }}</a>
        </span>
      </app-alert>
    } @else {
      <p class="sr-only" role="status">{{ 'common.loading' | translate }}</p>
    }
  `,
})
export class DetailState {
  readonly detail = input.required<Pick<Detail<unknown>, 'failed' | 'notFound' | 'reload'>>();
  /** Título de la sección, ya traducido, para que la página siga teniendo encabezado si falla. */
  readonly heading = input.required<string>();
  readonly backLink = input.required<string>();
}
