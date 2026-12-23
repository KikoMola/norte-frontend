import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { Button } from '../button/button';
import { Dialog, injectDialogClose, injectDialogData } from './dialog';

export interface Confirmation {
  /** La pregunta: «¿Anular el albarán A2026-00012?». Los textos, ya traducidos. */
  heading: string;
  /** Qué pasa al aceptar. */
  body: string;
  /** El verbo de la acción: «Anular albarán». */
  action: string;
  /** Roja, para lo que no se puede deshacer. */
  danger?: boolean;
}

/**
 * Pide confirmación antes de algo que no se deshace con un clic. Se cierra con `true` al aceptar.
 *
 *   this.dialogs.open<Confirmation, boolean>(ConfirmDialog, { … }).subscribe((yes) => yes && this.void());
 */
@Component({
  selector: 'app-confirm-dialog',
  imports: [Button, Dialog, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-dialog [heading]="data.heading" [description]="data.body">
      <div dialogActions class="contents">
        <button appButton type="button" variant="ghost" (click)="close()">
          {{ 'ui.dialog.cancel' | translate }}
        </button>
        <button
          appButton
          type="button"
          [variant]="data.danger ? 'danger' : 'primary'"
          (click)="close(true)"
        >
          {{ data.action }}
        </button>
      </div>
    </app-dialog>
  `,
})
export class ConfirmDialog {
  protected readonly data = injectDialogData<Confirmation>();
  protected readonly close = injectDialogClose<boolean>();
}
