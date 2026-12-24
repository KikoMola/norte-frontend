import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { type NavSection, SectionNav } from '../../ui/section-nav/section-nav';

export interface AreaSection {
  /** Su texto es `keys` + `key`. */
  key: string;
  route: string;
  exact?: boolean;
}

/**
 * Las secciones de un área (catálogo, tesorería…) bajo la cabecera de cada una de sus páginas: app-section-nav con los
 * textos de `keys`, donde también está el nombre de la navegación (`label`).
 *
 *   <app-area-nav keys="treasury.sections." [sections]="sections" />
 */
@Component({
  selector: 'app-area-nav',
  imports: [SectionNav, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-section-nav [sections]="translated()" [label]="keys() + 'label' | translate" />
  `,
})
export class AreaNav {
  private readonly translate = inject(TranslateService);
  private readonly language = toSignal(this.translate.stream('common.cancel'));

  readonly keys = input.required<string>();
  readonly sections = input.required<readonly AreaSection[]>();

  protected readonly translated = computed<NavSection[]>(() => {
    this.language();
    return this.sections().map(({ key, route, exact }) => ({
      label: this.translate.instant(this.keys() + key) as string,
      route,
      exact,
    }));
  });
}
