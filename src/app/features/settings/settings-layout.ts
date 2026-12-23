import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { type BusinessModule } from '../../api';
import { Session } from '../../core/auth/session';
import { PageHeader } from '../../ui/page-header/page-header';

interface SettingsSection {
  label: string;
  route: string;
  /** Solo si el tenant tiene contratado ese módulo. */
  module?: BusinessModule;
}

/** Solo las secciones que existen; las series de facturación y el resto se añaden con sus pasos. */
const SECTIONS: SettingsSection[] = [
  { label: 'settings.sections.company', route: 'empresa' },
  { label: 'settings.sections.taxes', route: 'impuestos' },
  { label: 'settings.sections.paymentMethods', route: 'formas-de-pago' },
  { label: 'settings.sections.stages', route: 'embudo', module: 'crm' },
];

/**
 * Ajustes: las secciones en una fila bajo el título, con el mismo aspecto que las pestañas, y debajo la elegida. Son
 * enlaces, no pestañas: cada sección es una página con su URL.
 */
@Component({
  selector: 'app-settings-layout',
  imports: [PageHeader, RouterLink, RouterLinkActive, RouterOutlet, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-page-header [heading]="'settings.title' | translate" [floating]="false" />
    <nav
      class="-mx-(--gutter,0px) -mt-6 flex gap-6 overflow-x-auto px-(--gutter,0px)"
      [attr.aria-label]="'settings.sections.label' | translate"
    >
      @for (section of sections(); track section.route) {
        <a
          class="relative py-3 font-medium whitespace-nowrap text-text-2 no-underline -outline-offset-2 hover:text-text"
          [routerLink]="section.route"
          routerLinkActive="!text-text after:absolute after:inset-x-0 after:bottom-0 after:h-[3px] after:bg-mark"
          ariaCurrentWhenActive="page"
          #link
          (isActiveChange)="$event && reveal(link)"
        >
          {{ section.label | translate }}
        </a>
      }
    </nav>
    <div class="min-w-0 pt-2 [&>router-outlet]:hidden">
      <router-outlet />
    </div>
  `,
})
export class SettingsLayout {
  private readonly session = inject(Session);
  protected readonly sections = computed(() =>
    SECTIONS.filter((section) => !section.module || this.session.modules().has(section.module)),
  );

  /** En pantallas estrechas la fila se desplaza: la sección abierta tiene que quedar a la vista. */
  protected reveal(link: HTMLElement): void {
    link.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }
}
