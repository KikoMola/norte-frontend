import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { JournalEntriesService, type JournalEntry, type JournalSource } from '../../api';
import { Session } from '../../core/auth/session';
import { injectConfirm } from '../../core/forms/confirm';
import { Actions } from '../../core/http/actions';
import { Detail } from '../../core/http/detail';
import { DetailState } from '../../core/http/detail-state';
import { handles } from '../../core/http/http-context';
import { injectFormatter } from '../../core/i18n/formatter';
import { Badge } from '../../ui/badge/badge';
import { Button } from '../../ui/button/button';
import { PageHeader } from '../../ui/page-header/page-header';
import { Toasts } from '../../ui/toast/toast';
import { EntryLines } from './entry-lines';

/** Un asiento. Los manuales se anulan con otro al revés; los automáticos se corrigen en su factura. */
@Component({
  selector: 'app-journal-entry-page',
  imports: [Badge, Button, DetailState, EntryLines, PageHeader, RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if (detail.value(); as entry) {
      <app-page-header
        [heading]="'accounting.entry.title' | translate: { number: entry.number }"
        [back]="'accounting.journal.title' | translate"
        backLink="/contabilidad"
      >
        @if (entry.reversedBy) {
          <app-badge headerBadge>{{ 'accounting.entry.reversed' | translate }}</app-badge>
        }
        <p headerMeta class="text-text-2">
          {{ format.date(entry.date) }} · {{ entry.description }} ·
          {{ 'accounting.kinds.' + entry.kind | translate }}
        </p>
        @if (canEdit && entry.kind === 'manual' && !entry.reversedBy) {
          <button
            appButton
            type="button"
            [loading]="actions.busy() === 'reverse'"
            (click)="reverse(entry)"
          >
            {{ 'accounting.entry.reverse' | translate }}
          </button>
        }
      </app-page-header>

      <div class="flex max-w-[840px] flex-col gap-6">
        <app-entry-lines [entry]="entry" />
        @if (entry.source; as source) {
          <p class="text-text-2">
            {{ 'accounting.entry.fromInvoice' | translate }}
            <a class="font-semibold text-text underline" [routerLink]="sourceLink(source)">{{
              'accounting.entry.seeInvoice' | translate
            }}</a>
          </p>
        }
        @if (entry.reverses; as other) {
          <p class="text-text-2">
            {{ 'accounting.entry.reverses' | translate }}
            <a
              class="num font-semibold text-text underline"
              [routerLink]="['/contabilidad/asientos', other.id]"
              >{{ other.number }}</a
            >
          </p>
        }
        @if (entry.reversedBy; as other) {
          <p class="text-text-2">
            {{ 'accounting.entry.reversedBy' | translate }}
            <a
              class="num font-semibold text-text underline"
              [routerLink]="['/contabilidad/asientos', other.id]"
              >{{ other.number }}</a
            >
          </p>
        }
      </div>
    } @else {
      <app-detail-state
        [detail]="detail"
        [heading]="'accounting.journal.title' | translate"
        backLink="/contabilidad"
      />
    }
  `,
})
export class JournalEntryPage {
  readonly entryId = input.required<string>();

  private readonly api = inject(JournalEntriesService);
  private readonly confirm = injectConfirm();
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  private readonly translate = inject(TranslateService);
  protected readonly format = injectFormatter();
  protected readonly canEdit = inject(Session).can('accounting:edit');
  protected readonly actions = new Actions<'reverse'>();

  protected readonly detail = new Detail<JournalEntry>(this.entryId, (id) =>
    this.api.getJournalEntry(id, { observe: 'response', context: handles(404) }),
  );

  protected readonly sourceLink = (source: JournalSource) => [
    source.kind === 'invoice' ? '/facturas' : '/facturas-recibidas',
    source.id,
  ];

  protected reverse(entry: JournalEntry): void {
    this.confirm('accounting.entry.reverse', { number: entry.number }).subscribe(() =>
      this.actions.run(
        'reverse',
        this.api.reverseJournalEntry(entry.id, { 'Idempotency-Key': crypto.randomUUID() }),
        (reversal) => {
          this.toasts.success(
            this.translate.instant('accounting.entry.reverseDone', { number: reversal.number }),
          );
          void this.router.navigate(['/contabilidad/asientos', reversal.id]);
        },
      ),
    );
  }
}
