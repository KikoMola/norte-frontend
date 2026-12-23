import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { Alert } from '../../ui/alert/alert';
import { Button } from '../../ui/button/button';
import { Icon } from '../../ui/icon/icon';
import type { FormSaver } from './form-saver';

/** Lo que el servidor dice del formulario entero: que alguien lo ha cambiado a la vez o por qué no lo acepta. */
@Component({
  selector: 'app-form-messages',
  imports: [Alert, Button, Icon, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if (saver().stale()) {
      <app-alert tone="warn">
        {{ 'common.stale' | translate }}
        <button alertActions appButton size="sm" type="button" (click)="reload.emit()">
          <app-icon name="lucideRefreshCw" />{{ 'common.reload' | translate }}
        </button>
      </app-alert>
    }
    @if (saver().message(); as message) {
      <app-alert tone="err">{{ message }}</app-alert>
    }
  `,
})
export class FormMessages {
  readonly saver = input.required<FormSaver>();
  readonly reload = output<void>();
}
