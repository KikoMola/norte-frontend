import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { type AuditEvent, OpportunitiesService } from '../../api';
import { I18n } from '../../core/i18n/i18n';
import { formatDate, formatMoney } from '../../core/i18n/format';
import { History, type HistoryEvent, type HistoryStatus } from '../../ui/history/history';

/** Historial de una oportunidad (paso 2.6) con nombres de campo y valores legibles: «Negociación», «18.400,00 €». */
@Component({
  selector: 'app-opportunity-history',
  imports: [History, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-history
      [events]="events()"
      [status]="status()"
      [hasMore]="cursor() !== null"
      [subject]="'opportunities.detail.historySubject' | translate"
      (more)="load(true)"
      (retry)="load()"
    />
  `,
})
export class OpportunityHistory {
  private readonly api = inject(OpportunitiesService);
  private readonly translate = inject(TranslateService);
  private readonly i18n = inject(I18n);
  private readonly destroyRef = inject(DestroyRef);

  readonly opportunityId = input.required<string>();
  /** Cambia cada vez que la oportunidad se guarda: el historial se vuelve a pedir. */
  readonly version = input<unknown>();

  /** Se traducen al pintarlos: el historial puede llegar antes que los textos de la feature, y el idioma cambia. */
  private readonly language = toSignal(this.translate.stream('opportunities.fields'));
  private readonly loaded = signal<AuditEvent[]>([]);
  protected readonly events = computed(() => {
    this.language();
    return this.loaded().map((event) => this.toEvent(event));
  });
  protected readonly status = signal<HistoryStatus>('loading');
  protected readonly cursor = signal<string | null>(null);

  constructor() {
    effect(() => {
      this.opportunityId();
      this.version();
      this.load();
    });
  }

  protected load(more = false): void {
    this.status.set('loading');
    this.api
      .listOpportunityHistory(this.opportunityId(), {
        limit: 20,
        cursor: more ? (this.cursor() ?? undefined) : undefined,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => {
          this.loaded.update((current) => (more ? [...current, ...page.items] : page.items));
          this.cursor.set(page.pageInfo.hasNext ? (page.pageInfo.nextCursor ?? null) : null);
          this.status.set('ready');
        },
        error: () => this.status.set('error'),
      });
  }

  private toEvent(event: AuditEvent): HistoryEvent {
    return {
      id: event.id,
      occurredAt: event.occurredAt,
      action: event.action,
      actor: event.actor?.name,
      changes: event.changes.map((change) => ({
        label: this.label(change.field),
        from: this.value(change.field, change.from),
        to: this.value(change.field, change.to),
      })),
    };
  }

  private label(field: string): string {
    const key = `opportunities.fields.${field}`;
    const translated = this.translate.instant(key) as string;
    return translated === key ? field : translated;
  }

  private value(field: string, raw: string | null): string | null {
    if (raw === null) {
      return null;
    }
    const language = this.i18n.current();
    switch (field) {
      case 'amount':
        return formatMoney({ amount: raw, currency: 'EUR' }, language);
      case 'probability':
        return `${raw} %`;
      case 'expectedCloseDate':
        return formatDate(raw, language);
      case 'status':
        return this.translate.instant(`opportunities.status.${raw}`) as string;
      case 'lossReason':
        return this.translate.instant(`opportunities.lossReasons.${raw}`) as string;
      default:
        return raw;
    }
  }
}
