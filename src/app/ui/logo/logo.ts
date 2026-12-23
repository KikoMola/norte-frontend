import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * El símbolo de Norte: una flecha que apunta arriba, en dos piezas, como la plantilla con la que se pintan las flechas
 * amarillas del Camino. Decorativo: el nombre accesible lo pone quien lo usa.
 */
@Component({
  selector: 'app-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'grid shrink-0 place-items-center bg-mark text-on-mark',
    'aria-hidden': 'true',
    '[style.width.px]': 'size()',
    '[style.height.px]': 'size()',
    '[style.border-radius.px]': 'size() * 0.2',
  },
  template: `
    <svg viewBox="0 0 24 24" [attr.width]="size() * 0.64" [attr.height]="size() * 0.64">
      <path
        fill="currentColor"
        d="M12 1.5 22.5 12 18.7 15.8 12 9.1 5.3 15.8 1.5 12ZM12 12.6 14.7 15.3V22.5H9.3V15.3Z"
      />
    </svg>
  `,
})
export class Logo {
  /** Lado del cuadro, en píxeles. */
  readonly size = input(28);
}
