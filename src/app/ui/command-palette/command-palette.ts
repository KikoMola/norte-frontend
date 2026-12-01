import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core';

import { Icon, type IconName } from '../icon/icon';

export interface CommandItem {
  id: string;
  /** Texto principal, ya traducido. */
  label: string;
  /** Dato secundario a la derecha (NIF, empresa…). */
  detail?: string | null;
  icon: IconName;
}

export interface CommandGroup {
  /** Nombre del grupo, ya traducido: «Empresas». */
  label: string;
  items: readonly CommandItem[];
}

/**
 * Paleta de comandos (paso 2.8): un campo de búsqueda con la lista de resultados agrupada debajo. Sigue el patrón
 * combobox de ARIA: el foco se queda en el campo, ↑ y ↓ mueven la opción activa (`aria-activedescendant`), Intro la
 * elige e Inicio/Fin van a la primera y la última. Quién la usa busca (escucha `query`) y decide qué hacer al elegir.
 *
 *   <app-command-palette [groups]="groups()" [(query)]="text" [label]="…" (picked)="open($event)" />
 */
@Component({
  selector: 'app-command-palette',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-h-0 flex-col' },
  template: `
    <div class="flex items-center gap-2 border-b border-border px-4">
      <app-icon name="lucideSearch" class="text-text-2" />
      <input
        #field
        class="h-14 min-w-0 flex-1 bg-transparent text-body text-text outline-none placeholder:text-text-3"
        type="text"
        role="combobox"
        autocomplete="off"
        spellcheck="false"
        aria-autocomplete="list"
        [attr.aria-label]="label()"
        [attr.aria-controls]="listId"
        [attr.aria-expanded]="flat().length > 0"
        [attr.aria-activedescendant]="activeId()"
        [placeholder]="placeholder()"
        [value]="query()"
        (input)="query.set(field.value)"
        (keydown)="key($event)"
      />
    </div>
    <div
      class="min-h-0 overflow-y-auto p-2"
      [id]="listId"
      role="listbox"
      tabindex="-1"
      [attr.aria-label]="label()"
      (click)="pickAt($event)"
      (keydown)="key($event)"
    >
      @for (group of groups(); track group.label; let g = $index) {
        @if (group.items.length) {
          <div role="group" [attr.aria-labelledby]="listId + '-g' + g" class="mb-2 last:mb-0">
            <div
              class="px-2 py-1 font-condensed text-small font-medium text-text-2"
              [id]="listId + '-g' + g"
            >
              {{ group.label }}
            </div>
            @for (item of group.items; track item.id) {
              <div
                role="option"
                class="flex cursor-pointer items-center gap-3 rounded-r px-2 py-2 text-text"
                [class.bg-accent-soft]="activeId() === optionId(item)"
                [id]="optionId(item)"
                [attr.aria-selected]="activeId() === optionId(item)"
                [attr.data-index]="indexOf(item)"
              >
                <app-icon [name]="item.icon" [size]="16" class="text-text-2" />
                <span class="min-w-0 flex-1 truncate">{{ item.label }}</span>
                @if (item.detail) {
                  <span class="truncate text-small text-text-2">{{ item.detail }}</span>
                }
              </div>
            }
          </div>
        }
      }
      @if (!flat().length && emptyText()) {
        <p class="px-2 py-6 text-center text-text-2" role="status">{{ emptyText() }}</p>
      }
    </div>
  `,
})
export class CommandPalette {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly groups = input.required<readonly CommandGroup[]>();
  readonly label = input.required<string>();
  readonly placeholder = input('');
  /** Se enseña cuando no hay nada que elegir; vacío, no se enseña nada. */
  readonly emptyText = input('');
  readonly query = model('');
  readonly picked = output<CommandItem>();

  protected readonly listId = `command-list-${nextId++}`;
  protected readonly active = signal(0);
  protected readonly flat = computed(() => this.groups().flatMap((group) => group.items));
  protected readonly activeId = computed(() => {
    const item = this.flat()[this.active()];
    return item ? this.optionId(item) : null;
  });

  constructor() {
    // Nuevos resultados: la primera opción vuelve a ser la activa.
    effect(() => {
      this.groups();
      this.active.set(0);
    });
    afterNextRender(() => this.host.nativeElement.querySelector('input')?.focus());
  }

  protected optionId(item: CommandItem): string {
    return `${this.listId}-${item.id}`;
  }

  protected indexOf(item: CommandItem): number {
    return this.flat().indexOf(item);
  }

  /** Clic en una opción: la lista escucha por todas (el foco se queda en el campo, como pide el patrón). */
  protected pickAt(event: MouseEvent): void {
    const option = (event.target as HTMLElement).closest<HTMLElement>('[role="option"]');
    const item = option ? this.flat()[Number(option.dataset['index'])] : undefined;
    if (item) {
      this.picked.emit(item);
    }
  }

  protected key(event: KeyboardEvent): void {
    const count = this.flat().length;
    if (!count) {
      return;
    }
    const moves: Record<string, () => number> = {
      ArrowDown: () => (this.active() + 1) % count,
      ArrowUp: () => (this.active() - 1 + count) % count,
      Home: () => 0,
      End: () => count - 1,
    };
    if (event.key in moves) {
      event.preventDefault();
      this.active.set(moves[event.key]!());
      this.scrollActive();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      this.picked.emit(this.flat()[this.active()]!);
    }
  }

  private scrollActive(): void {
    const id = this.activeId();
    if (id) {
      this.host.nativeElement
        .querySelector(`#${CSS.escape(id)}`)
        ?.scrollIntoView?.({ block: 'nearest' });
    }
  }
}

let nextId = 0;
