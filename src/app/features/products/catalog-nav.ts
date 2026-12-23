import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { type NavSection, SectionNav } from '../../ui/section-nav/section-nav';

/** Las secciones del catálogo: productos, tarifas y familias. */
@Component({
  selector: 'app-catalog-nav',
  imports: [SectionNav, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-section-nav [sections]="sections()" [label]="'products.sections.label' | translate" />
  `,
})
export class CatalogNav {
  private readonly translate = inject(TranslateService);
  private readonly language = toSignal(this.translate.stream('products.sections.label'));

  protected readonly sections = computed<NavSection[]>(() => {
    this.language();
    return [
      { label: this.text('products'), route: '/productos', exact: true },
      { label: this.text('priceLists'), route: '/productos/tarifas' },
      { label: this.text('families'), route: '/productos/familias' },
    ];
  });

  private text(section: string): string {
    return this.translate.instant(`products.sections.${section}`) as string;
  }
}
