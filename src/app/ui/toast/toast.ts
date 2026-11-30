import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injectable,
  Injector,
  Provider,
  inject,
  signal,
} from '@angular/core';
import {
  NgpToast,
  NgpToastManager,
  NgpToastRef,
  injectToastContext,
  provideToastConfig,
} from 'ng-primitives/toast';
import { TranslatePipe } from '@ngx-translate/core';

import { Button } from '../button/button';
import { Icon, IconName } from '../icon/icon';

export type ToastTone = 'success' | 'error' | 'info';

export interface Toast {
  id: number;
  tone: ToastTone;
  /** Texto ya traducido. */
  message: string;
  /** Traza del servidor, para errores (se muestra en pequeño). */
  traceId?: string;
}

const DURATION_MS: Record<ToastTone, number> = { success: 5000, info: 5000, error: 10000 };
const ICON: Record<ToastTone, IconName> = {
  success: 'lucideCircleCheck',
  error: 'lucideCircleAlert',
  info: 'lucideInfo',
};

/** Configuración del gestor de avisos de Angular Primitives: abajo a la derecha, hasta cuatro a la vez. */
export function provideToasts(): Provider[] {
  return provideToastConfig({
    placement: 'bottom-end',
    gap: 8,
    offsetBottom: 16,
    offsetRight: 16,
    offsetLeft: 16,
    maxToasts: 4,
    swipeDirections: ['right', 'bottom'],
  });
}

/**
 * Avisos efímeros (paso 0.27). El texto llega traducido; el estado se anuncia siempre con texto, no solo color.
 *
 * Quien los pinta es el `NgpToastManager` de Angular Primitives: los apila, pausa el tiempo mientras el ratón o el
 * foco están encima, permite cerrarlos deslizando y los hace alcanzables con F6. `items` es la lista de avisos
 * vivos; un aviso sale de ella cuando el gestor lo retira (por tiempo, al cerrarlo o al deslizarlo).
 */
@Injectable({ providedIn: 'root' })
export class Toasts {
  private readonly manager = inject(NgpToastManager);
  private nextId = 0;
  private host: Injector | null = null;
  private readonly refs = new Map<number, NgpToastRef<Toast>>();
  readonly items = signal<Toast[]>([]);

  show(tone: ToastTone, message: string, traceId?: string): number {
    const toast: Toast = { id: this.nextId++, tone, message, traceId };
    this.items.update((items) => [...items, toast]);
    this.render(toast);
    return toast.id;
  }

  success(message: string): number {
    return this.show('success', message);
  }

  error(message: string, traceId?: string): number {
    return this.show('error', message, traceId);
  }

  dismiss(id: number): void {
    const ref = this.refs.get(id);
    this.forget(id);
    void ref?.dismiss();
  }

  /** app-toaster presta su inyector para pintar los avisos; los que llegaron antes se pintan ahora. */
  attach(injector: Injector): void {
    this.host = injector;
    this.items().forEach((toast) => this.render(toast));
  }

  detach(): void {
    this.host = null;
    this.refs.clear();
  }

  /** El aviso ha salido de pantalla. */
  forget(id: number): void {
    this.refs.delete(id);
    this.items.update((items) => items.filter((toast) => toast.id !== id));
  }

  private render(toast: Toast): void {
    if (!this.host || this.refs.has(toast.id)) {
      return;
    }
    this.refs.set(
      toast.id,
      this.manager.show<Toast>(ToastView, {
        context: toast,
        placement: 'bottom-end',
        duration: DURATION_MS[toast.tone],
        injector: this.host,
      }),
    );
  }
}

/**
 * Un aviso (`ngpToast`): superficie oscura sobre claro y al revés, como en el lienzo. Los errores llevan
 * `role="alert"` para anunciarse en cuanto aparecen; el resto entra en la región «status» del gestor.
 * Las variables `--ngp-toast-*` las calcula el primitivo: con ellas se apilan hacia arriba y siguen al dedo.
 */
@Component({
  imports: [Button, Icon, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  hostDirectives: [NgpToast],
  host: {
    class:
      'absolute bottom-0 right-0 flex w-[min(400px,calc(100vw-32px))] items-start gap-3 rounded-lg bg-text py-3 pl-4 pr-3 text-body text-bg shadow-pop ' +
      'z-(--ngp-toast-z-index) translate-x-(--ngp-toast-swipe-amount-x) ' +
      'translate-y-[calc(var(--ngp-toast-swipe-amount-y)_-_var(--ngp-toast-offset))] ' +
      'transition-[translate,opacity] duration-200 starting:translate-y-4 starting:opacity-0 ' +
      'data-[visible=false]:pointer-events-none data-[visible=false]:opacity-0 data-swiping:transition-none',
    '[attr.role]': 'toast.tone === "error" ? "alert" : null',
  },
  template: `
    <app-icon
      [name]="icon"
      class="mt-0.5"
      [class.text-ok-bg]="toast.tone === 'success'"
      [class.text-err-bg]="toast.tone === 'error'"
    />
    <span class="flex flex-1 flex-col gap-0.5">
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
 * Punto de anclaje de los avisos, uno por aplicación (en el shell): presta su inyector al gestor para que los
 * avisos se pinten con las traducciones y el tema de la aplicación. No pinta nada por sí mismo: el gestor crea la
 * región «Avisos» en el body.
 */
@Component({
  selector: 'app-toaster',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '',
})
export class Toaster {
  constructor() {
    const toasts = inject(Toasts);
    toasts.attach(inject(Injector));
    inject(DestroyRef).onDestroy(() => toasts.detach());
  }
}
