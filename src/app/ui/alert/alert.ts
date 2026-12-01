import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { Icon, type IconName } from '../icon/icon';

export type AlertTone = 'info' | 'ok' | 'warn' | 'err';

const ICONS: Record<AlertTone, IconName> = {
  info: 'lucideInfo',
  ok: 'lucideCircleCheck',
  warn: 'lucideTriangleAlert',
  err: 'lucideCircleAlert',
};

/**
 * Aviso dentro de la página (paso 1.18), no efímero como un toast: «esta factura está vencida», «no se ha podido
 * cargar». El tono se dice con icono y texto, no solo con color. Los de error y aviso son `role="alert"` y se
 * anuncian al aparecer; los informativos, `role="status"`. No hay primitivo de Angular Primitives para esto: es un
 * bloque de texto con su semántica ARIA.
 *
 *   <app-alert tone="warn" [heading]="'Vencida' | translate">Venció el 30 de diciembre.</app-alert>
 */
@Component({
  selector: 'app-alert',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'flex items-start gap-3 rounded-lg border px-4 py-3 text-body',
    '[class]': 'toneClasses()',
    '[attr.role]': 'tone() === "err" || tone() === "warn" ? "alert" : "status"',
  },
  template: `
    <app-icon [name]="icon()" [size]="18" class="mt-px shrink-0" />
    <div class="flex min-w-0 flex-1 flex-col gap-0.5">
      @if (heading()) {
        <p class="font-medium">{{ heading() }}</p>
      }
      <div class="text-text-2"><ng-content /></div>
    </div>
    <ng-content select="[alertActions]" />
  `,
})
export class Alert {
  readonly tone = input<AlertTone>('info');
  /** Título, ya traducido. */
  readonly heading = input<string>();

  protected readonly icon = computed(() => ICONS[this.tone()]);
  protected readonly toneClasses = computed(
    () =>
      ({
        info: 'border-accent-soft bg-accent-soft text-accent-text',
        ok: 'border-ok-bg bg-ok-bg text-ok',
        warn: 'border-warn bg-warn-bg text-warn',
        err: 'border-err-bg bg-err-bg text-err',
      })[this.tone()],
  );
}
