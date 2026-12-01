import { HttpResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { type Opportunity, type OpportunityLossReason, OpportunitiesService } from '../../api';
import { applyServerErrors, controlErrorMessage } from '../../core/forms/server-errors';
import { handles, toProblem } from '../../core/http/http-context';
import { Button } from '../../ui/button/button';
import { Dialog, injectDialogClose, injectDialogData } from '../../ui/dialog/dialog';
import { Field } from '../../ui/field/field';
import { Select, type SelectOption } from '../../ui/select/select';
import { Textarea } from '../../ui/textarea/textarea';

/** Lo que devuelven los diálogos: la oportunidad actualizada. Sin valor, se canceló. */
export type OpportunityUpdate = Opportunity;

/** Datos del diálogo: la oportunidad y su ETag para If-Match. */
export interface OpportunityDialogData {
  opportunity: Opportunity;
  etag: string;
}

export const LOSS_REASONS: OpportunityLossReason[] = [
  'price',
  'competitor',
  'timing',
  'no_budget',
  'no_decision',
  'no_response',
  'other',
];

/** La ETag de una oportunidad sale de su versión: el embudo la mueve sin pedir antes el detalle. */
export const etagOf = (opportunity: Opportunity) => `"${opportunity.version}"`;

const body = (response: HttpResponse<Opportunity>) => response.body!;

/** Dar por ganada (paso 2.6), con una nota opcional. */
@Component({
  selector: 'app-win-opportunity-dialog',
  imports: [Button, Dialog, Field, ReactiveFormsModule, Textarea, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form [formGroup]="form" (ngSubmit)="save()" novalidate>
      <app-dialog
        [heading]="'opportunities.win.title' | translate: { title: data.opportunity.title }"
        [description]="'opportunities.win.description' | translate"
      >
        <app-field
          [label]="'opportunities.win.note' | translate"
          [hint]="'opportunities.win.noteHelp' | translate"
          [error]="errorFor('note')"
        >
          <textarea appTextarea rows="3" maxlength="1000" formControlName="note"></textarea>
        </app-field>
        <div dialogActions class="contents">
          <button appButton type="button" variant="ghost" (click)="close()">
            {{ 'opportunities.cancel' | translate }}
          </button>
          <button appButton type="submit" variant="primary" [loading]="saving()">
            {{ 'opportunities.win.submit' | translate }}
          </button>
        </div>
      </app-dialog>
    </form>
  `,
})
export class WinOpportunityDialog {
  protected readonly data = injectDialogData<OpportunityDialogData>();
  protected readonly close = injectDialogClose<OpportunityUpdate>();
  private readonly api = inject(OpportunitiesService);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly form = inject(NonNullableFormBuilder).group({
    note: ['', Validators.maxLength(1000)],
  });
  protected readonly saving = signal(false);
  private readonly formEvents = toSignal(this.form.events);

  protected errorFor(path: string): string | null {
    this.formEvents();
    return controlErrorMessage(this.form.get(path), this.translate);
  }

  protected save(): void {
    if (this.saving()) {
      return;
    }
    this.saving.set(true);
    this.api
      .winOpportunity(
        this.data.opportunity.id,
        { note: this.form.getRawValue().note.trim() || null },
        { 'If-Match': this.data.etag },
        { observe: 'response', context: handles(422) },
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => this.close(body(response)),
        error: (error: unknown) => {
          this.saving.set(false);
          const problem = toProblem(error);
          if (problem?.status === 422) {
            applyServerErrors(this.form, problem);
          }
        },
      });
  }
}

/** Dar por perdida (paso 2.6): el motivo es obligatorio, la nota no. */
@Component({
  selector: 'app-lose-opportunity-dialog',
  imports: [Button, Dialog, Field, ReactiveFormsModule, Select, Textarea, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form [formGroup]="form" (ngSubmit)="save()" novalidate>
      <app-dialog
        [heading]="'opportunities.lose.title' | translate: { title: data.opportunity.title }"
        [description]="'opportunities.lose.description' | translate"
      >
        <app-field
          [label]="'opportunities.lose.reason' | translate"
          [error]="errorFor('reason')"
          required
        >
          <app-select
            formControlName="reason"
            [options]="reasons"
            [placeholder]="'opportunities.lose.reasonPlaceholder' | translate"
          />
        </app-field>
        <app-field [label]="'opportunities.lose.note' | translate" [error]="errorFor('note')">
          <textarea appTextarea rows="3" maxlength="1000" formControlName="note"></textarea>
        </app-field>
        <div dialogActions class="contents">
          <button appButton type="button" variant="ghost" (click)="close()">
            {{ 'opportunities.cancel' | translate }}
          </button>
          <button appButton type="submit" variant="primary" [loading]="saving()">
            {{ 'opportunities.lose.submit' | translate }}
          </button>
        </div>
      </app-dialog>
    </form>
  `,
})
export class LoseOpportunityDialog {
  protected readonly data = injectDialogData<OpportunityDialogData>();
  protected readonly close = injectDialogClose<OpportunityUpdate>();
  private readonly api = inject(OpportunitiesService);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly fb = inject(NonNullableFormBuilder);
  protected readonly form = this.fb.group({
    reason: this.fb.control<OpportunityLossReason | ''>('', Validators.required),
    note: ['', Validators.maxLength(1000)],
  });
  protected readonly reasons: SelectOption<OpportunityLossReason | ''>[] = LOSS_REASONS.map(
    (reason) => ({
      value: reason,
      label: this.translate.instant(`opportunities.lossReasons.${reason}`) as string,
    }),
  );
  protected readonly saving = signal(false);
  private readonly formEvents = toSignal(this.form.events);

  protected errorFor(path: string): string | null {
    this.formEvents();
    return controlErrorMessage(this.form.get(path), this.translate);
  }

  protected save(): void {
    if (this.saving()) {
      return;
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    const { reason, note } = this.form.getRawValue();
    this.api
      .loseOpportunity(
        this.data.opportunity.id,
        { reason: reason as OpportunityLossReason, note: note.trim() || null },
        { 'If-Match': this.data.etag },
        { observe: 'response', context: handles(422) },
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => this.close(body(response)),
        error: (error: unknown) => {
          this.saving.set(false);
          const problem = toProblem(error);
          if (problem?.status === 422) {
            applyServerErrors(this.form, problem);
          }
        },
      });
  }
}
