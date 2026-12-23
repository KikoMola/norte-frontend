import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { NgpDialog, NgpDialogOverlay } from 'ng-primitives/dialog';
import { filter } from 'rxjs';

import { injectDialogClose, injectDialogData } from '../../ui/dialog/dialog';
import { type NavGroup, Sidebar } from '../../ui/sidebar/sidebar';
import { Account } from './account';

/**
 * Navegación del móvil (por debajo de 900 px): la barra lateral en un cajón modal de Angular Primitives (`ngpDialog`),
 * que atrapa el foco, se cierra con Escape o al pulsar fuera y se cierra solo al navegar. El shell lo carga la primera
 * vez que se pulsa «Abrir el menú», así no pesa en el bundle inicial.
 */
@Component({
  selector: 'app-mobile-nav',
  imports: [Account, NgpDialog, NgpDialogOverlay, Sidebar, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      ngpDialogOverlay
      class="fixed inset-0 z-50 bg-overlay data-enter:animate-fade-in data-exit:animate-fade-out"
    >
      <div
        ngpDialog
        class="fixed inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-bg shadow-pop outline-none data-enter:animate-drawer-in data-exit:animate-drawer-out"
        [attr.aria-label]="'shell.nav.label' | translate"
      >
        <app-sidebar
          [groups]="groups"
          [collapsible]="false"
          [label]="'shell.nav.label' | translate"
          [homeLabel]="'shell.homeLink' | translate"
          [collapseLabel]="'shell.collapse' | translate"
          [expandLabel]="'shell.expand' | translate"
        >
          <app-account sidebarEnd />
        </app-sidebar>
      </div>
    </div>
  `,
})
export class MobileNav {
  protected readonly groups = injectDialogData<NavGroup[]>();

  constructor() {
    const close = injectDialogClose();
    inject(Router)
      .events.pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => close());
  }
}
