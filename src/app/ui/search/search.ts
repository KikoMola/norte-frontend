import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { NgpInput } from 'ng-primitives/input';
import { NgpSearch, NgpSearchClear } from 'ng-primitives/search';
import { TranslatePipe } from '@ngx-translate/core';

import { Button } from '../button/button';
import { Icon } from '../icon/icon';

/**
 * Buscador de barra de herramientas (input-group del lienzo): icono de lupa, 40 px y foco en todo el grupo.
 * Usa los primitivos `ngpSearch`, `ngpInput` y `ngpSearchClear` de Angular Primitives: Escape vacía el texto y el
 * botón de limpiar solo aparece cuando hay algo escrito (fuera del orden de tabulación, como pide el primitivo).
 *
 *   <app-search [(value)]="q" placeholder="Buscar por nombre o NIF" label="Buscar empresas" />
 */
@Component({
  selector: 'app-search',
  imports: [Button, Icon, NgpInput, NgpSearchClear, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  hostDirectives: [NgpSearch],
  host: {
    class:
      'flex h-10 items-center gap-2 rounded-r border border-border-strong bg-surface pl-3 pr-1 text-text-3 ' +
      'focus-within:border-accent focus-within:outline-2 focus-within:-outline-offset-1 focus-within:outline-accent',
  },
  template: `
    <app-icon name="lucideSearch" />
    <input
      ngpInput
      type="search"
      class="h-full min-w-0 flex-1 border-0 bg-transparent text-body text-text outline-none placeholder:text-text-3 [&::-webkit-search-cancel-button]:appearance-none"
      [placeholder]="placeholder()"
      [attr.aria-label]="label()"
      [value]="value()"
      (input)="value.set($any($event.target).value)"
    />
    <button
      appButton
      ngpSearchClear
      type="button"
      variant="ghost"
      size="sm"
      iconOnly
      class="text-text-2 data-empty:invisible"
      [attr.aria-label]="'ui.search.clear' | translate"
    >
      <app-icon name="lucideX" />
    </button>
  `,
})
export class Search {
  readonly value = model('');
  readonly placeholder = input('');
  readonly label = input.required<string>();
}
