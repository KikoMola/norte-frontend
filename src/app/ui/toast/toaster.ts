import { ChangeDetectionStrategy, Component, DestroyRef, Injector, inject } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import {
  NgpToast,
  NgpToastManager,
  NgpToastRef,
  injectToastContext,
  provideToastConfig,
} from 'ng-primitives/toast';

import { Button } from '../button/button';
import { Icon, IconName } from '../icon/icon';
import { Toast, ToastTone, Toasts } from './toast';

const DURATION_MS: Record<ToastTone, number> = { success: 5000, info: 5000, error: 10000 };
const ICON: Record<ToastTone, IconName> = {
  success: 'lucideCircleCheck',
  error: 'lucideCircleAlert',
  info: 'lucideInfo',
};

/**
 * Un aviso (`ngpToast`): superficie oscura sobre claro y al revés. Los errores llevan
 * `role="alert"` para anunciarse en cuanto aparecen; el resto entra en la región «status» del gestor.
 * Las variables `--ngp-toast-*` las calcula el primitivo: con ellas se apilan hacia arriba y siguen al dedo.
 */
@Component({
  imports: [Button, Icon, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  hostDirectives: [NgpToast],
  host: {
    class:
      'absolute bottom-0 right-0 flex w-[min(400px,calc(100vw-32px))] items-start gap-3 rounded-r bg-text py-2.5 pl-4 pr-3 text-body text-bg shadow-pop ' +
      'z-(--ngp-toast-z-index) translate-x-(--ngp-toast-swipe-amount-x) ' +
      'translate-y-[calc(var(--ngp-toast-swipe-amount-y)_-_var(--ngp-toast-offset))] ' +
      'transition-[translate,opacity] duration-200 starting:translate-y-4 starting:opacity-0 ' +
      'data-[visible=false]:pointer-events-none data-[visible=false]:opacity-0 data-swiping:transition-none',
    '[attr.role]': 'toast.tone === "error" ? "alert" : null',
  },
  template: `
    <app-icon [name]="icon" class="mt-[7px]" [size]="18" />
    <span class="flex flex-1 flex-col gap-0.5 py-1.5">
      <span>{{ toast.message }}</span>
      @if (toast.traceId) {
        <span class="num text-micro opacity-80">{{
          'ui.trace' | translate: { traceId: toast.traceId }
        }}</span>
      }
    </span>
    <button
      appButton
      variant="ghost"
      size="sm"
      iconOnly
      class="!text-bg data-hover:!bg-transparent data-hover:opacity-80"
      [attr.aria-label]="'ui.toast.close' | translate"
      (click)="toasts.dismiss(toast.id)"
    >
      <app-icon name="lucideX" />
    </button>
  `,
})
export class ToastView {
  protected readonly toasts = inject(Toasts);
  protected readonly toast = injectToastContext<Toast>();
  protected readonly icon = ICON[this.toast.tone];

  constructor() {
    inject(DestroyRef).onDestroy(() => this.toasts.forget(this.toast.id));
  }
}

/**
 * Quien pinta los avisos de `Toasts`, uno por aplicación. Lo hace el `NgpToastManager` de Angular Primitives: abajo a
 * la derecha y hasta cuatro a la vez, los apila, pausa el tiempo mientras el ratón o el foco están encima, permite
 * cerrarlos deslizando y los hace alcanzables con F6. Va en su propio archivo para cargarse con `@defer`: así el
 * gestor no pesa en el arranque.
 */
@Component({
  selector: 'app-toaster',
  providers: [
    NgpToastManager,
    provideToastConfig({
      placement: 'bottom-end',
      gap: 8,
      offsetBottom: 16,
      offsetRight: 16,
      offsetLeft: 16,
      maxToasts: 4,
      swipeDirections: ['right', 'bottom'],
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '',
})
export class Toaster {
  constructor() {
    const toasts = inject(Toasts);
    const manager = inject(NgpToastManager);
    const injector = inject(Injector);
    const refs = new Map<number, NgpToastRef<Toast>>();
    toasts.attach({
      show: (toast) =>
        refs.set(
          toast.id,
          manager.show<Toast>(ToastView, {
            context: toast,
            placement: 'bottom-end',
            duration: DURATION_MS[toast.tone],
            injector,
          }),
        ),
      dismiss: (id) => {
        void refs.get(id)?.dismiss();
        refs.delete(id);
      },
    });
    inject(DestroyRef).onDestroy(() => toasts.detach());
  }
}
