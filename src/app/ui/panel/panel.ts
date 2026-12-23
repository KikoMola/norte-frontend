import { ChangeDetectionStrategy, Component, booleanAttribute, input } from '@angular/core';

/**
 * Sección de una página: un filete de tinta, el título debajo y el contenido, sin caja. Las secciones se separan con
 * filetes y aire, como en un impreso; las cajas se reservan para lo que flota o se arrastra.
 *
 *   <app-panel heading="Datos fiscales">
 *     <button appButton panelActions>…</button>
 *     …cuerpo…
 *     <div panelFooter>…</div>
 *   </app-panel>
 *
 * Con `split` (formularios) el título y la ayuda van en una columna a la izquierda y los campos a la derecha; en
 * pantallas estrechas se apilan. Sin título, es el contenido tal cual.
 */
@Component({
  selector: 'app-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block min-w-0',
    '[class.border-t]': '!!heading()',
    '[class.border-text]': '!!heading()',
  },
  template: `
    <div
      [class]="
        split()
          ? 'grid grid-cols-[220px_minmax(0,1fr)] gap-x-10 max-[900px]:grid-cols-1'
          : 'flex flex-col'
      "
    >
      @if (heading()) {
        <header
          class="flex flex-wrap justify-between gap-x-4 gap-y-2"
          [class]="split() ? 'items-start pt-4 max-[900px]:pb-4' : 'min-h-14 items-center py-3'"
        >
          <div class="flex flex-col gap-1">
            <h2 class="wide text-h3">{{ heading() }}</h2>
            @if (description()) {
              <p class="text-small text-text-2">{{ description() }}</p>
            }
          </div>
          <div class="flex flex-wrap items-center gap-2 empty:hidden">
            <ng-content select="[panelActions]" />
          </div>
        </header>
      }
      <div class="min-w-0" [class.pt-4]="split() && heading()" [class.max-[900px]:pt-0]="split()">
        <ng-content />
      </div>
    </div>
    <ng-content select="[panelFooter]" />
  `,
})
export class Panel {
  readonly heading = input<string>();
  /** Ayuda bajo el título, ya traducida. */
  readonly description = input<string>();
  /** Título a la izquierda y contenido a la derecha: para los apartados de un formulario. */
  readonly split = input(false, { transform: booleanAttribute });
}
