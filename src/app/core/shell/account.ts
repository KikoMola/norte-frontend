import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  computed,
  inject,
  input,
} from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { Button } from '../../ui/button/button';
import { Icon } from '../../ui/icon/icon';
import { Session } from '../auth/session';
import { I18n } from '../i18n/i18n';
import { Theme } from '../theme/theme';

/**
 * Pie de la navegación: quién ha entrado y en qué organización, y las preferencias que valen para toda la aplicación
 * (tema e idioma) junto a cerrar sesión. Va en la barra lateral y en el cajón del móvil; `compact` es la versión de la
 * barra contraída, en una columna de iconos.
 */
@Component({
  selector: 'app-account',
  imports: [Button, Icon, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'flex flex-col gap-2 border-t border-border-strong/40 pt-3',
    '[class.items-center]': 'compact()',
  },
  template: `
    @if (session.user(); as user) {
      <div
        class="flex items-center gap-2.5"
        [class.px-2]="!compact()"
        [attr.aria-label]="'topbar.account' | translate: { name: displayName() }"
        role="group"
      >
        <span
          class="grid size-8 shrink-0 place-items-center rounded-full bg-text text-micro font-semibold text-bg"
          aria-hidden="true"
          >{{ session.initials() }}</span
        >
        <span class="flex min-w-0 flex-col text-small leading-4" [class.sr-only]="compact()">
          <span class="truncate font-semibold">{{ displayName() }}</span>
          <span class="num truncate text-text-2" [title]="user.tenantId">
            {{ 'topbar.tenant' | translate }} {{ user.tenantId.slice(0, 8) }}
          </span>
        </span>
      </div>
    }
    <div class="flex" [class]="compact() ? 'flex-col' : 'gap-0.5 px-0.5'">
      @let themeLabel =
        (theme.resolved() === 'dark' ? 'topbar.themeToLight' : 'topbar.themeToDark') | translate;
      <button
        appButton
        variant="ghost"
        iconOnly
        [attr.aria-label]="themeLabel"
        [title]="themeLabel"
        (click)="theme.toggle()"
      >
        <app-icon [name]="theme.resolved() === 'dark' ? 'lucideSun' : 'lucideMoon'" />
      </button>
      @let languageLabel =
        'topbar.switchLanguage' | translate: { language: ('languages.' + i18n.next() | translate) };
      <!-- Solo icono: un texto visible distinto del nombre accesible incumple WCAG 2.5.3. -->
      <button
        appButton
        variant="ghost"
        iconOnly
        [attr.aria-label]="languageLabel"
        [title]="languageLabel"
        (click)="switchLanguage()"
      >
        <app-icon name="lucideLanguages" />
      </button>
      <button
        appButton
        variant="ghost"
        iconOnly
        [class.ml-auto]="!compact()"
        [attr.aria-label]="'topbar.logout' | translate"
        [title]="'topbar.logout' | translate"
        (click)="session.logout()"
      >
        <app-icon name="lucideLogOut" />
      </button>
    </div>
  `,
})
export class Account {
  protected readonly session = inject(Session);
  protected readonly theme = inject(Theme);
  protected readonly i18n = inject(I18n);

  readonly compact = input(false, { transform: booleanAttribute });

  protected readonly displayName = computed(() => {
    const user = this.session.user();
    return user?.name || user?.username || '';
  });

  protected switchLanguage(): void {
    void this.i18n.use(this.i18n.next());
  }
}
