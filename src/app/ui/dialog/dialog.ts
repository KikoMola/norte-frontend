import {
  ChangeDetectionStrategy,
  Component,
  Injectable,
  Injector,
  Type,
  inject,
  input,
} from '@angular/core';
import {
  NgpDialog,
  NgpDialogDescription,
  NgpDialogManager,
  NgpDialogOverlay,
  NgpDialogTitle,
  injectDialogRef,
} from 'ng-primitives/dialog';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable } from 'rxjs';

import { Button } from '../button/button';
import { Icon } from '../icon/icon';

/**
 * Abre diálogos (paso 1.18) con el `NgpDialogManager` de Angular Primitives: foco atrapado dentro, Escape y clic fuera
 * para cerrar, el resto de la página inerte y el foco de vuelta donde estaba al cerrar. Cada diálogo es un componente
 * que lee sus datos con {@link injectDialogData} y se cierra con un resultado.
 *
 *   this.dialogs.open(PaymentDialog, { invoice }).subscribe((paid) => …);
 */
@Injectable({ providedIn: 'root' })
export class Dialogs {
  private readonly manager = inject(NgpDialogManager);

  /**
   * Emite el resultado al cerrarse (`undefined` si se cancela) y termina. Con `injector` (el de quien lo abre), el
   * diálogo ve lo que provee su ruta, como las traducciones de la feature; sin él, solo lo de la raíz.
   */
  open<D, R>(component: Type<unknown>, data: D, injector?: Injector): Observable<R | undefined> {
    return this.manager.open<D, R>(component, { data, injector }).afterClosed;
  }
}

/** Datos con los que se abrió el diálogo actual. */
export function injectDialogData<D>(): D {
  return injectDialogRef<D>().data;
}

/** Cierra el diálogo actual con un resultado (o sin él, para cancelar). */
export function injectDialogClose<R>(): (result?: R) => void {
  const ref = injectDialogRef<unknown, R>();
  return (result?: R) => void ref.close(result);
}

/**
 * Envoltura visual de un diálogo del lienzo: fondo oscurecido, superficie de 480 px con radio 6, título y descripción
 * enlazados por ARIA (`ngpDialogTitle`, `ngpDialogDescription`), botón de cerrar y acciones al pie
 * (`[dialogActions]`). Aparece con la animación de las capas flotantes.
 *
 *   <app-dialog [heading]="'…' | translate" [description]="'…' | translate">
 *     …contenido…
 *     <div dialogActions>…botones…</div>
 *   </app-dialog>
 */
@Component({
  selector: 'app-dialog',
  imports: [
    Button,
    Icon,
    NgpDialog,
    NgpDialogDescription,
    NgpDialogOverlay,
    NgpDialogTitle,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      ngpDialogOverlay
      class="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-overlay p-4 data-enter:animate-fade-in data-exit:animate-fade-out"
    >
      <div
        ngpDialog
        class="flex max-h-[calc(100dvh-32px)] w-full max-w-[480px] flex-col overflow-y-auto rounded-lg border border-border bg-surface text-text shadow-pop outline-none data-enter:animate-overlay-in data-exit:animate-overlay-out"
      >
        <header class="flex items-start justify-between gap-3 px-5 pb-1 pt-4">
          <h2 ngpDialogTitle class="text-h3">{{ heading() }}</h2>
          <button
            appButton
            type="button"
            variant="ghost"
            size="sm"
            iconOnly
            class="-mr-1.5"
            [attr.aria-label]="'ui.dialog.close' | translate"
            (click)="close()"
          >
            <app-icon name="lucideX" />
          </button>
        </header>
        @if (description()) {
          <p ngpDialogDescription class="px-5 text-small text-text-2">{{ description() }}</p>
        }
        <div class="flex flex-col gap-4 px-5 py-4"><ng-content /></div>
        <footer class="flex flex-wrap justify-end gap-2 border-t border-border px-5 py-3">
          <ng-content select="[dialogActions]" />
        </footer>
      </div>
    </div>
  `,
})
export class Dialog {
  /** Título, ya traducido. */
  readonly heading = input.required<string>();
  /** Explicación bajo el título, ya traducida. */
  readonly description = input<string>();

  protected readonly close = injectDialogClose();
}
