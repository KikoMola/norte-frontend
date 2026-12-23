import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';

export interface Step {
  id: string;
  /** Texto ya traducido. */
  label: string;
}

/**
 * Recorrido por etapas en orden, con la actual marcada en amarillo («estás aquí»). Solo informa: no se puede pulsar.
 * Es una lista ordenada y la etapa en curso lleva `aria-current="step"`. Con `current` a null, el recorrido terminó y
 * todas se dan por pasadas. Si no cabe, se desplaza (también con el teclado) y arranca con la etapa en curso a la vista.
 *
 *   <app-steps [steps]="stages()" [current]="deal.stageId" [label]="'Etapas' | translate" />
 */
@Component({
  selector: 'app-steps',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'relative block overflow-x-auto',
    '[attr.role]': 'overflows() ? "group" : null',
    '[attr.tabindex]': 'overflows() ? 0 : null',
    '[attr.aria-label]': 'overflows() ? label() : null',
  },
  template: `
    <ol class="flex min-w-max gap-1" [attr.aria-label]="label()">
      @for (step of steps(); track step.id; let i = $index; let first = $first) {
        <li
          class="flex h-9 flex-1 items-center justify-center px-7 text-small whitespace-nowrap"
          [class]="
            i === index()
              ? 'bg-mark font-semibold text-on-mark'
              : i < index()
                ? 'bg-surface-3 font-medium text-text'
                : 'bg-surface-2 text-text-2'
          "
          [style.clip-path]="first ? shapes.first : shapes.rest"
          [style.margin-left.px]="first ? 0 : -10"
          [attr.aria-current]="i === index() ? 'step' : null"
        >
          {{ step.label }}
        </li>
      }
    </ol>
  `,
})
export class Steps {
  readonly steps = input.required<readonly Step[]>();
  readonly current = input<string | null>(null);
  /** Nombre del recorrido para lectores de pantalla, ya traducido. */
  readonly label = input.required<string>();

  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly overflows = signal(false);

  constructor() {
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => this.measure());
      observer.observe(this.element);
      inject(DestroyRef).onDestroy(() => observer.disconnect());
    }
    afterRenderEffect(() => {
      this.steps();
      this.index();
      this.measure();
      const current = this.element.querySelector<HTMLElement>('[aria-current]');
      if (current) {
        this.element.scrollLeft =
          current.offsetLeft - (this.element.clientWidth - current.offsetWidth) / 2;
      }
    });
  }

  private measure(): void {
    this.overflows.set(this.element.scrollWidth > this.element.clientWidth);
  }

  /** Posición de la etapa en curso; sin ella, detrás de la última. */
  protected readonly index = computed(() => {
    const found = this.steps().findIndex((step) => step.id === this.current());
    return found === -1 ? this.steps().length : found;
  });

  /** Cada etapa es una flecha que encaja en la siguiente. */
  protected readonly shapes = {
    first: 'polygon(0 0, calc(100% - 12px) 0, 100% 50%, calc(100% - 12px) 100%, 0 100%)',
    rest: 'polygon(0 0, calc(100% - 12px) 0, 100% 50%, calc(100% - 12px) 100%, 0 100%, 12px 50%)',
  };
}
