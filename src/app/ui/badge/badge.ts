import { ChangeDetectionStrategy, Component, booleanAttribute, input } from '@angular/core';

export type BadgeTone = 'ok' | 'warn' | 'err' | 'info' | 'neutral';

/**
 * Etiqueta de estado o categoría del lienzo (pasos 1.10 y 1.18): «Pagada», «Vencida», «Facturación». El color nunca
 * es lo único que la distingue: siempre lleva texto. El punto de color es opcional (`dot`, por defecto sí).
 *
 *   <app-badge tone="err">Vencida</app-badge>
 *   <app-badge tone="info" [dot]="false">Facturación</app-badge>
 */
@Component({
  selector: 'app-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class:
      'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-small font-medium',
    '[class.bg-ok-bg]': 'tone() === "ok"',
    '[class.text-ok]': 'tone() === "ok"',
    '[class.bg-warn-bg]': 'tone() === "warn"',
    '[class.text-warn]': 'tone() === "warn"',
    '[class.bg-err-bg]': 'tone() === "err"',
    '[class.text-err]': 'tone() === "err"',
    '[class.bg-accent-soft]': 'tone() === "info"',
    '[class.text-accent-text]': 'tone() === "info"',
    '[class.bg-neu-bg]': 'tone() === "neutral"',
    '[class.text-neu]': 'tone() === "neutral"',
  },
  template: `
    @if (dot()) {
      <span class="size-1.5 shrink-0 rounded-full bg-current" aria-hidden="true"></span>
    }
    <ng-content />
  `,
})
export class Badge {
  readonly tone = input<BadgeTone>('neutral');
  readonly dot = input(true, { transform: booleanAttribute });
}
