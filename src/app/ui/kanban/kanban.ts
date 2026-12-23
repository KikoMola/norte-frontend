import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  Directive,
  ElementRef,
  Injector,
  TemplateRef,
  afterNextRender,
  contentChild,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import { Icon } from '../icon/icon';

export interface KanbanColumn<T> {
  id: string;
  /** Nombre de la columna, ya traducido. */
  title: string;
  /** Cuántas tiene en total (puede haber más que las que se pintan). */
  count: number;
  /** Cifra a la derecha de la cabecera, ya formateada: «38.500 €». */
  total?: string;
  items: readonly T[];
  /** Si acepta tarjetas: una columna de ganadas, por ejemplo, solo se ve. */
  droppable?: boolean;
  /** Tono de la cabecera: `ok` para la de ganadas. */
  tone?: 'ok';
  /** Texto del botón para ver las que no caben («Ver 6 más»); sin él, no hay botón. */
  more?: string;
}

export interface KanbanMove {
  itemId: string;
  from: string;
  to: string;
}

/** Plantilla de la tarjeta: `<ng-template appKanbanCard let-item>…</ng-template>`. */
@Directive({ selector: 'ng-template[appKanbanCard]' })
export class KanbanCard {
  readonly template = inject<TemplateRef<{ $implicit: unknown }>>(TemplateRef);
}

/**
 * Tablero por columnas (paso 2.6, embudo de oportunidades). Las tarjetas se arrastran de una columna
 * a otra y, sin ratón, cada una tiene un botón «Mover» que con ← y → la lleva a la columna anterior o siguiente: es la
 * alternativa por teclado que pide WCAG 2.1.1 y 2.5.7. Cada movimiento se anuncia en una región viva.
 *
 * El botón va en la esquina superior derecha de la tarjeta: la primera línea de la plantilla le deja 20 px libres.
 *
 * El tablero no cambia nada: emite `moved` y quien lo usa actualiza sus columnas (y deshace si el servidor falla).
 *
 *   <app-kanban [columns]="columns()" [itemId]="id" [itemLabel]="title" [moveLabel]="…" [movedText]="…"
 *               (moved)="move($event)">
 *     <ng-template appKanbanCard let-deal>…</ng-template>
 *   </app-kanban>
 */
@Component({
  selector: 'app-kanban',
  imports: [Icon, NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <p class="sr-only" [id]="hintId">{{ hint() }}</p>
    <div
      class="-mx-(--gutter,0px) grid auto-cols-[minmax(212px,1fr)] grid-flow-col gap-3 overflow-x-auto px-(--gutter,0px) pb-2 max-[700px]:auto-cols-[82%]"
    >
      @for (column of columns(); track column.id) {
        <section
          class="flex min-h-[420px] flex-col gap-3 rounded-lg bg-surface-2 p-2.5"
          [class.outline-2]="dropTarget() === column.id"
          [class.outline-accent]="dropTarget() === column.id"
          [attr.aria-label]="column.title"
          [attr.data-column]="column.id"
          (dragover)="over($event, column)"
          (dragleave)="dropTarget.set(null)"
          (drop)="drop($event, column)"
        >
          <header class="flex flex-col px-1.5 pt-1" [class.text-ok]="column.tone === 'ok'">
            <h2 class="flex items-baseline justify-between gap-2 text-body font-semibold">
              <span class="truncate">{{ column.title }}</span>
              <span class="num font-medium">{{ column.count }}</span>
            </h2>
            @if (column.total) {
              <span class="num text-small" [class.text-text-2]="column.tone !== 'ok'">{{
                column.total
              }}</span>
            }
          </header>
          <ul class="flex flex-col gap-2">
            @for (item of column.items; track itemId()(item)) {
              <li
                class="group relative flex flex-col gap-2 rounded-r border border-border bg-surface p-3 transition-colors duration-100 hover:border-border-strong"
                [class.cursor-grab]="column.droppable !== false"
                [class.opacity-50]="dragging() === itemId()(item)"
                [attr.draggable]="column.droppable !== false"
                [attr.data-item]="itemId()(item)"
                (dragstart)="start($event, item, column)"
                (dragend)="end()"
              >
                <ng-container
                  [ngTemplateOutlet]="card()?.template ?? null"
                  [ngTemplateOutletContext]="{ $implicit: item }"
                />
                @if (column.droppable !== false) {
                  <button
                    type="button"
                    class="absolute top-1.5 right-1 inline-flex h-8 w-6 cursor-grab items-center justify-center rounded-r text-text-3 hover:bg-surface-3 hover:text-text"
                    [attr.aria-label]="moveLabel()(item)"
                    [attr.aria-describedby]="hintId"
                    [attr.data-move]="itemId()(item)"
                    (keydown)="key($event, item, column)"
                  >
                    <app-icon name="lucideGripVertical" [size]="16" />
                  </button>
                }
              </li>
            }
          </ul>
          @if (column.more) {
            <button
              type="button"
              class="cursor-pointer self-start rounded-r px-2 py-1.5 text-small font-medium text-text hover:bg-surface-3"
              (click)="showMore.emit(column.id)"
            >
              {{ column.more }}
            </button>
          }
        </section>
      }
    </div>
    <p class="sr-only" aria-live="polite">{{ announcement() }}</p>
  `,
})
export class Kanban<T> {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  readonly columns = input.required<readonly KanbanColumn<T>[]>();
  readonly itemId = input.required<(item: T) => string>();
  /** Nombre accesible del botón de mover: «Mover Renovación de prensas, en Negociación». */
  readonly moveLabel = input.required<(item: T) => string>();
  /** Lo que se anuncia tras mover: «Renovación de prensas, movida a Pendiente de firma». */
  readonly movedText = input.required<(item: T, column: string) => string>();
  /** Instrucciones del botón de mover. */
  readonly hint = input('');

  readonly moved = output<KanbanMove>();
  /** Se pulsó «Ver N más» en esa columna. */
  readonly showMore = output<string>();

  protected readonly card = contentChild(KanbanCard);
  protected readonly dragging = signal<string | null>(null);
  protected readonly dropTarget = signal<string | null>(null);
  protected readonly announcement = signal('');
  protected readonly hintId = `kanban-hint-${nextId++}`;
  private dragFrom: string | null = null;

  protected start(event: DragEvent, item: T, column: KanbanColumn<T>): void {
    const id = this.itemId()(item);
    this.dragging.set(id);
    this.dragFrom = column.id;
    event.dataTransfer?.setData('text/plain', id);
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
    }
  }

  protected end(): void {
    this.dragging.set(null);
    this.dropTarget.set(null);
  }

  protected over(event: DragEvent, column: KanbanColumn<T>): void {
    if (this.dragging() && column.droppable !== false && column.id !== this.dragFrom) {
      event.preventDefault();
      this.dropTarget.set(column.id);
    }
  }

  protected drop(event: DragEvent, column: KanbanColumn<T>): void {
    event.preventDefault();
    const id = this.dragging();
    const from = this.dragFrom;
    this.end();
    if (id && from && from !== column.id && column.droppable !== false) {
      this.emit(id, from, column);
    }
  }

  protected key(event: KeyboardEvent, item: T, column: KanbanColumn<T>): void {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') {
      return;
    }
    event.preventDefault();
    const droppable = this.columns().filter((candidate) => candidate.droppable !== false);
    const index = droppable.findIndex((candidate) => candidate.id === column.id);
    const target = droppable[index + (event.key === 'ArrowRight' ? 1 : -1)];
    if (target) {
      this.emit(this.itemId()(item), column.id, target);
    }
  }

  private emit(itemId: string, from: string, to: KanbanColumn<T>): void {
    const item = this.columns()
      .flatMap((column) => column.items)
      .find((candidate) => this.itemId()(candidate) === itemId);
    this.moved.emit({ itemId, from, to: to.id });
    if (item) {
      this.announcement.set(this.movedText()(item, to.title));
    }
    // La tarjeta se vuelve a pintar en su columna nueva: el foco sigue en su botón de mover.
    afterNextRender(
      () =>
        this.host.nativeElement
          .querySelector<HTMLElement>(`[data-move="${CSS.escape(itemId)}"]`)
          ?.focus(),
      { injector: this.injector },
    );
  }
}

let nextId = 0;
