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

import { type AuditEvent, CompaniesService } from '../../api';
import { I18n } from '../../core/i18n/i18n';
import { countryName, formatMoney } from '../../core/i18n/format';
import { History, type HistoryEvent, type HistoryStatus } from '../../ui/history/history';

/**
 * Historial de una empresa (pasos 1.4 y 1.10) con nombres de campo y valores como los lee una persona: «el país»,
 * «España», «10.000,00 €», «sí». Con `limit` enseña solo los últimos cambios (resumen de la ficha).
 */
@Component({
  selector: 'app-company-history',
  imports: [History, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-history
      [events]="events()"
      [status]="status()"
      [hasMore]="!limit() && cursor() !== null"
      [subject]="'companies.detail.history.subject' | translate"
      (more)="load(true)"
      (retry)="load()"
    />
  `,
})
export class CompanyHistory {
  private readonly api = inject(CompaniesService);
  private readonly translate = inject(TranslateService);
  private readonly i18n = inject(I18n);
  private readonly destroyRef = inject(DestroyRef);

  readonly companyId = input.required<string>();
  /** Solo los últimos N cambios, sin «Ver más». */
  readonly limit = input<number>();
  /** Cambia cada vez que la empresa se guarda: el historial se vuelve a pedir. */
  readonly version = input<unknown>();

  /** Se traducen al pintarlos: el historial puede llegar antes que los textos de la feature, y el idioma cambia. */
  private readonly language = toSignal(this.translate.stream('companies.fields'));
  private readonly loaded = signal<AuditEvent[]>([]);
  protected readonly events = computed(() => {
    this.language();
    return this.loaded().map((event) => this.toEvent(event));
  });
  protected readonly status = signal<HistoryStatus>('loading');
  protected readonly cursor = signal<string | null>(null);

  constructor() {
    effect(() => {
      this.companyId();
      this.version();
      this.load();
    });
  }

  protected load(more = false): void {
    this.status.set('loading');
    this.api
      .listCompanyHistory(this.companyId(), {
        limit: this.limit() ?? 20,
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
    const key = `companies.fields.${field}`;
    const translated = this.translate.instant(key) as string;
    return translated === key ? field : translated;
  }

  private value(field: string, raw: string | null): string | null {
    if (raw === null) {
      return null;
    }
    switch (field) {
      case 'isCustomer':
      case 'isSupplier':
        return this.translate.instant(`companies.values.${raw}`) as string;
      case 'creditLimit':
        return formatMoney({ amount: raw, currency: 'EUR' }, this.i18n.current());
      case 'address.country':
        return countryName(raw, this.i18n.current());
      default:
        return raw;
    }
  }
}
