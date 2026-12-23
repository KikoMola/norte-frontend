import { HttpResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  FormArray,
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { type OpportunityStageList, OpportunitiesService } from '../../api';
import { Session } from '../../core/auth/session';
import { applyServerErrors, controlErrorMessage } from '../../core/forms/server-errors';
import { handles, toProblem } from '../../core/http/http-context';
import { Alert } from '../../ui/alert/alert';
import { Button } from '../../ui/button/button';
import { FormActions } from '../../ui/form-actions/form-actions';
import { Icon } from '../../ui/icon/icon';
import { Input } from '../../ui/input/input';
import { Toasts } from '../../ui/toast/toast';

const MAX_STAGES = 12;

interface StageRow {
  /** Clave para pintar la fila; la de una etapa nueva no va al servidor. */
  key: string;
  id: string | null;
  openCount: number;
}

/**
 * Etapas del embudo (paso 2.6), como lista ordenada que se guarda entera: renombrar, cambiar la probabilidad,
 * reordenar con botones (también con teclado), añadir y quitar. No deja quitar una con oportunidades abiertas.
 */
@Component({
  selector: 'app-opportunity-stages-page',
  imports: [Alert, Button, FormActions, Icon, Input, ReactiveFormsModule, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <form
      [formGroup]="form"
      (ngSubmit)="save()"
      novalidate
      class="flex max-w-[760px] flex-col gap-6"
    >
      <header class="flex max-w-[620px] flex-col gap-1">
        <h2 class="wide text-h2">{{ 'settings.stages.title' | translate }}</h2>
        <p class="text-text-2">{{ 'settings.stages.description' | translate }}</p>
      </header>
      <div>
        @if (!canEdit) {
          <p class="mb-4 text-small text-text-2">{{ 'settings.stages.readOnly' | translate }}</p>
        }
        @if (message()) {
          <app-alert class="mb-4" tone="warn">{{ message() }}</app-alert>
        }
        <table class="w-full border-collapse">
          <caption class="sr-only">
            {{
              'settings.stages.caption' | translate
            }}
          </caption>
          <thead>
            <tr class="border-b border-text text-left text-small text-text-2">
              <th scope="col" class="pb-2 align-bottom font-medium">
                {{ 'settings.stages.name' | translate }}
              </th>
              <th scope="col" class="w-36 pb-2 align-bottom font-medium max-[700px]:w-22">
                {{ 'settings.stages.probability' | translate }}
              </th>
              <th scope="col" class="w-28 pb-2 font-medium max-[700px]:hidden">
                {{ 'settings.stages.openHeading' | translate }}
              </th>
              <th scope="col" class="w-32 pb-2 max-[700px]:w-25">
                <span class="sr-only">{{ 'settings.stages.actions' | translate }}</span>
              </th>
            </tr>
          </thead>
          <tbody formArrayName="items">
            @for (row of rows(); track row.key; let i = $index, last = $last) {
              <tr [formGroupName]="i" class="border-b border-border">
                <td class="py-2 pr-3 max-[700px]:pr-2">
                  <input
                    appInput
                    formControlName="name"
                    maxlength="60"
                    [attr.aria-label]="('settings.stages.name' | translate) + ' ' + (i + 1)"
                    [attr.aria-invalid]="invalid(i, 'name')"
                  />
                  @if (errorFor(i, 'name'); as error) {
                    <span class="mt-1 block text-small text-err">{{ error }}</span>
                  }
                </td>
                <td class="py-2 pr-3 max-[700px]:pr-2">
                  <input
                    appInput
                    numeric
                    inputmode="numeric"
                    maxlength="3"
                    formControlName="probability"
                    [attr.aria-label]="('settings.stages.probability' | translate) + ' ' + (i + 1)"
                    [attr.aria-invalid]="invalid(i, 'probability')"
                  />
                </td>
                <td class="num py-2 pr-3 text-small text-text-2 max-[700px]:hidden">
                  {{ row.openCount }}
                </td>
                <td class="py-2">
                  @if (canEdit) {
                    <span class="flex justify-end gap-1 max-[700px]:gap-0">
                      <button
                        appButton
                        variant="ghost"
                        size="sm"
                        iconOnly
                        type="button"
                        [disabled]="i === 0"
                        [attr.aria-label]="'settings.stages.up' | translate: { name: nameAt(i) }"
                        (click)="shift(i, -1)"
                      >
                        <app-icon name="lucideArrowUp" [size]="16" />
                      </button>
                      <button
                        appButton
                        variant="ghost"
                        size="sm"
                        iconOnly
                        type="button"
                        [disabled]="last"
                        [attr.aria-label]="'settings.stages.down' | translate: { name: nameAt(i) }"
                        (click)="shift(i, 1)"
                      >
                        <app-icon name="lucideArrowDown" [size]="16" />
                      </button>
                      <button
                        appButton
                        variant="ghost"
                        size="sm"
                        iconOnly
                        type="button"
                        [disabled]="rows().length === 1 || row.openCount > 0"
                        [attr.aria-label]="
                          'settings.stages.remove' | translate: { name: nameAt(i) }
                        "
                        (click)="remove(i)"
                      >
                        <app-icon name="lucideTrash2" [size]="16" />
                      </button>
                    </span>
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
        @if (canEdit && rows().length < maxStages) {
          <button appButton type="button" class="mt-4" (click)="add()">
            <app-icon name="lucidePlus" />{{ 'settings.stages.add' | translate }}
          </button>
        }
      </div>
      @if (canEdit) {
        <app-form-actions
          ><button appButton variant="primary" type="submit" [loading]="saving()">
            {{ 'settings.stages.save' | translate }}
          </button></app-form-actions
        >
      }
    </form>
  `,
})
export class OpportunityStagesPage {
  private readonly api = inject(OpportunitiesService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly toasts = inject(Toasts);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly canEdit = inject(Session).can('settings:edit');
  protected readonly maxStages = MAX_STAGES;

  protected readonly form = this.fb.group({ items: this.fb.array<FormGroup>([]) });
  /** Datos de cada fila que no se editan; van en paralelo a los controles y son los que repintan la lista. */
  protected readonly rows = signal<StageRow[]>([]);
  protected readonly saving = signal(false);
  protected readonly message = signal('');
  private etag = '';
  private readonly formEvents = toSignal(this.form.events);

  protected get items(): FormArray<FormGroup> {
    return this.form.controls.items;
  }

  constructor() {
    this.load();
  }

  private load(): void {
    this.api
      .listOpportunityStages({ observe: 'response' })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((response) => this.apply(response));
  }

  private apply(response: HttpResponse<OpportunityStageList>): void {
    this.etag = response.headers.get('ETag') ?? '';
    const stages = response.body?.items ?? [];
    this.rows.set(
      stages.map((stage) => ({ key: stage.id, id: stage.id, openCount: stage.openCount })),
    );
    this.items.clear();
    stages.forEach((stage) => this.items.push(this.row(stage.name, String(stage.probability))));
    if (!this.canEdit) {
      this.form.disable();
    }
  }

  private row(name: string, probability: string): FormGroup {
    return this.fb.group({
      name: [name, [Validators.required, Validators.maxLength(60)]],
      probability: [probability, [Validators.required, Validators.pattern(/^(100|\d{1,2})$/)]],
    });
  }

  protected nameAt(index: number): string {
    return (this.items.at(index)?.value as { name?: string }).name ?? '';
  }

  protected invalid(index: number, field: string): boolean | null {
    this.formEvents();
    const control = this.items.at(index)?.get(field);
    return control && control.invalid && control.touched ? true : null;
  }

  protected errorFor(index: number, field: string): string | null {
    this.formEvents();
    return controlErrorMessage(this.items.at(index)?.get(field) ?? null, this.translate);
  }

  protected add(): void {
    this.items.push(this.row('', '50'));
    this.rows.update((rows) => [...rows, { key: crypto.randomUUID(), id: null, openCount: 0 }]);
  }

  protected remove(index: number): void {
    this.items.removeAt(index);
    this.rows.update((rows) => rows.filter((_, i) => i !== index));
  }

  protected shift(index: number, by: -1 | 1): void {
    const target = index + by;
    const control = this.items.at(index);
    this.items.removeAt(index, { emitEvent: false });
    this.items.insert(target, control);
    const rows = [...this.rows()];
    [rows[index], rows[target]] = [rows[target]!, rows[index]!];
    this.rows.set(rows);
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
    this.message.set('');
    const items = this.items.controls.map((control, index) => {
      const value = control.getRawValue() as { name: string; probability: string };
      return {
        id: this.rows()[index]?.id ?? null,
        name: value.name.trim(),
        probability: Number(value.probability),
      };
    });
    this.api
      .replaceOpportunityStages(
        { items },
        { 'If-Match': this.etag },
        { observe: 'response', context: handles(409, 412, 422) },
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          this.saving.set(false);
          this.apply(response);
          this.toasts.success(this.translate.instant('settings.stages.saved') as string);
        },
        error: (error: unknown) => {
          this.saving.set(false);
          const problem = toProblem(error);
          if (problem?.status === 409) {
            this.message.set(this.translate.instant('settings.stages.inUse') as string);
          } else if (problem?.status === 412) {
            this.message.set(this.translate.instant('settings.stages.stale') as string);
            this.load();
          } else if (problem?.status === 422) {
            applyServerErrors(this.form, problem);
          }
        },
      });
  }
}
