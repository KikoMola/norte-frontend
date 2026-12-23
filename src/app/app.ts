import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { Session } from './core/auth/session';
import { Shell } from './core/shell/shell';
import { Button } from './ui/button/button';
import { Icon } from './ui/icon/icon';
import { Logo } from './ui/logo/logo';
import { Toaster } from './ui/toast/toaster';

/**
 * Raíz: decide qué se ve según la sesión. Con sesión, el shell; sin ella, la invitación a entrar
 * (el formulario de acceso es el de Keycloak, no hay login en Angular).
 */
@Component({
  selector: 'app-root',
  imports: [Button, Icon, Logo, Shell, Toaster, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @switch (session.status()) {
      @case ('authenticated') {
        <app-shell />
      }
      @case ('loading') {
        <main class="grid min-h-dvh place-items-center p-6">
          <p role="status" class="flex items-center gap-2 text-text-2">
            <app-icon name="lucideLoaderCircle" class="animate-spin" />
            {{ 'session.loading' | translate }}
          </p>
        </main>
      }
      @case ('anonymous') {
        <main
          class="grid min-h-dvh grid-cols-2 max-[900px]:grid-cols-1 max-[900px]:grid-rows-[38dvh_1fr]"
        >
          <!-- La flecha del Camino, a sangre: es la única vez que la marca ocupa la pantalla. -->
          <div class="relative overflow-hidden bg-mark text-on-mark" aria-hidden="true">
            <svg
              viewBox="0 0 24 24"
              preserveAspectRatio="xMidYMin meet"
              class="absolute top-[12%] left-1/2 h-[118%] -translate-x-1/2"
            >
              <path
                fill="currentColor"
                d="M12 1.5 22.5 12 18.7 15.8 12 9.1 5.3 15.8 1.5 12ZM12 12.6 14.7 15.3V22.5H9.3V15.3Z"
              />
            </svg>
          </div>
          <section
            class="flex flex-col justify-center gap-5 bg-surface px-[clamp(24px,7vw,112px)] py-12 max-[900px]:justify-start"
          >
            <p class="wide text-brand font-bold">{{ 'app.name' | translate }}</p>
            <h1 class="wide max-w-[12ch] text-display text-balance">
              {{ 'session.signedOutTitle' | translate }}
            </h1>
            <p class="max-w-[44ch] text-text-2">{{ 'session.signedOutBody' | translate }}</p>
            <button appButton variant="primary" class="mt-2 self-start" (click)="session.login()">
              {{ 'session.login' | translate }}
            </button>
          </section>
        </main>
      }
      @case ('error') {
        <main class="grid min-h-dvh place-items-center bg-surface p-6">
          <section class="flex w-full max-w-[440px] flex-col items-start gap-4" role="alert">
            <app-logo [size]="40" />
            <h1 class="text-h1">{{ 'session.errorTitle' | translate }}</h1>
            <p class="text-text-2">{{ 'session.errorBody' | translate }}</p>
            <button appButton variant="primary" (click)="session.load()">
              <app-icon name="lucideRefreshCw" />{{ 'session.retry' | translate }}
            </button>
          </section>
        </main>
      }
    }
    @defer (on idle) {
      <app-toaster />
    }
  `,
})
export class App {
  protected readonly session = inject(Session);
}
