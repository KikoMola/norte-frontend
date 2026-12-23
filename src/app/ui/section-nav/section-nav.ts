import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

export interface NavSection {
  /** Ya traducido. */
  label: string;
  route: string | readonly unknown[];
  /** Solo activa en su ruta exacta: para la primera sección, de la que cuelgan las demás. */
  exact?: boolean;
}

/**
 * Las secciones de un módulo en una fila bajo la cabecera de página, con el aspecto de las pestañas. Son enlaces, no
 * pestañas: cada sección es una página con su URL. En estrecho la fila se desplaza y la abierta queda a la vista.
 *
 *   <app-page-header [heading]="'treasury.title' | translate" />
 *   <app-section-nav [sections]="sections()" [label]="'treasury.sections.label' | translate" />
 */
@Component({
  selector: 'app-section-nav',
  imports: [RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block -mt-6 max-[900px]:-mt-5' },
  template: `
    <nav
      class="-mx-(--gutter,0px) flex gap-6 overflow-x-auto px-(--gutter,0px)"
      [attr.aria-label]="label()"
    >
      @for (section of sections(); track section.label) {
        <a
          class="relative py-3 font-medium whitespace-nowrap text-text-2 no-underline -outline-offset-2 hover:text-text"
          [routerLink]="section.route"
          [routerLinkActiveOptions]="{ exact: !!section.exact }"
          routerLinkActive="!text-text after:absolute after:inset-x-0 after:bottom-0 after:h-[3px] after:bg-mark"
          ariaCurrentWhenActive="page"
          #link
          (isActiveChange)="$event && reveal(link)"
        >
          {{ section.label }}
        </a>
      }
    </nav>
  `,
})
export class SectionNav {
  readonly sections = input.required<readonly NavSection[]>();
  /** Nombre de la navegación, ya traducido. */
  readonly label = input.required<string>();

  protected reveal(link: HTMLElement): void {
    link.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }
}
