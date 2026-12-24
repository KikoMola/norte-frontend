import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { map } from 'rxjs';

import { AccountsService, JournalEntriesService } from '../../api';
import { DateField, ISO_DATE } from '../../core/forms/date-field';
import { FormMessages } from '../../core/forms/form-messages';
import { FormSaver } from '../../core/forms/form-saver';
import { handles } from '../../core/http/http-context';
import { injectFormatter, todayIso } from '../../core/i18n/formatter';
import { Button } from '../../ui/button/button';
import { Combobox, type ComboboxOption } from '../../ui/combobox/combobox';
import { Field } from '../../ui/field/field';
import { FormActions } from '../../ui/form-actions/form-actions';
import { Icon } from '../../ui/icon/icon';
import { Input } from '../../ui/input/input';
import { PageHeader } from '../../ui/page-header/page-header';
import { Panel } from '../../ui/panel/panel';
import { Toasts } from '../../ui/toast/toast';
import { euros, toCents } from './accounting-format';

const AMOUNT = /^\d{1,15}([.,]\d{1,2})?$/;

/** Un asiento a mano. Se ve en todo momento lo que falta para que cuadre y no se guarda hasta entonces. */
@Component({
  selector: 'app-journal-entry-form-page',
  imports: [
    Button,
    Combobox,
    DateField,
    Field,
    FormActions,
    FormMessages,
    Icon,
    Input,
    PageHeader,
    Panel,
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-page-header
      [heading]="'accounting.journal.new' | translate"
      [back]="'accounting.journal.title' | translate"
      backLink="/contabilidad"
    />
    <form
      class="flex max-w-[920px] flex-col gap-10"
      [formGroup]="form"
      (ngSubmit)="save()"
      novalidate
    >
      <app-form-messages [saver]="saver" />
      <app-panel [heading]="'accounting.entry.data' | translate">
        <div class="grid grid-cols-[200px_minmax(0,1fr)] gap-x-5 gap-y-4 max-[700px]:grid-cols-1">
          <app-date-field
            [control]="form.controls.date"
            [label]="'accounting.journal.date' | translate"
            [error]="saver.errorFor('date')"
            required
          />
          <app-field
            [label]="'accounting.journal.description' | translate"
            [error]="saver.errorFor('description')"
            required
          >
            <input appInput formControlName="description" maxlength="200" />
          </app-field>
        </div>
      </app-panel>

      <app-panel [heading]="'accounting.entry.lines' | translate">
        <div class="flex flex-col gap-4">
          @for (line of form.controls.lines.controls; track line; let i = $index) {
            <fieldset
              class="grid grid-cols-[minmax(0,1fr)_140px_140px_40px] items-start gap-x-3 gap-y-3 border-b border-border pb-4 max-[700px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_40px]"
              [class]="i > 0 ? 'min-[701px]:[&_label]:sr-only' : ''"
              [formGroup]="line"
            >
              <legend class="sr-only">
                {{ 'accounting.entry.line' | translate: { n: i + 1 } }}
              </legend>
              <app-field
                class="max-[700px]:col-span-full"
                [label]="'accounting.entry.account' | translate"
                [error]="saver.errorFor('lines.' + i + '.accountId')"
                required
              >
                <app-combobox
                  formControlName="accountId"
                  [options]="accountOptions()"
                  [placeholder]="'accounting.entry.accountSearch' | translate"
                  [emptyText]="'accounting.entry.noAccounts' | translate"
                  [toggleLabel]="'accounting.entry.showAccounts' | translate"
                  (query)="query.set($event)"
                />
              </app-field>
              <app-field
                [label]="'accounting.entry.debit' | translate"
                [error]="saver.errorFor('lines.' + i + '.debit')"
              >
                <input
                  appInput
                  numeric
                  inputmode="decimal"
                  formControlName="debit"
                  (input)="line.controls.credit.setValue('')"
                />
              </app-field>
              <app-field
                [label]="'accounting.entry.credit' | translate"
                [error]="saver.errorFor('lines.' + i + '.credit')"
              >
                <input
                  appInput
                  numeric
                  inputmode="decimal"
                  formControlName="credit"
                  (input)="line.controls.debit.setValue('')"
                />
              </app-field>
              <button
                appButton
                iconOnly
                type="button"
                variant="ghost"
                class="self-end"
                [disabled]="form.controls.lines.length <= 2"
                [attr.aria-label]="'accounting.entry.removeLine' | translate: { n: i + 1 }"
                (click)="form.controls.lines.removeAt(i)"
              >
                <app-icon name="lucideTrash2" />
              </button>
            </fieldset>
          }
          <button
            appButton
            type="button"
            class="self-start"
            (click)="form.controls.lines.push(newLine())"
          >
            <app-icon name="lucidePlus" />{{ 'accounting.entry.addLine' | translate }}
          </button>
          <dl
            class="num ml-auto grid w-full max-w-[320px] grid-cols-2 gap-y-1.5"
            aria-live="polite"
          >
            <dt class="text-text-2">{{ 'accounting.entry.debit' | translate }}</dt>
            <dd class="text-right">{{ money(sums().debit) }}</dd>
            <dt class="text-text-2">{{ 'accounting.entry.credit' | translate }}</dt>
            <dd class="text-right">{{ money(sums().credit) }}</dd>
            <dt class="border-t border-text pt-1.5 font-semibold">
              {{ 'accounting.entry.difference' | translate }}
            </dt>
            <dd
              class="border-t border-text pt-1.5 text-right font-semibold"
              [class.text-err]="sums().debit !== sums().credit"
            >
              {{ money(sums().debit - sums().credit) }}
            </dd>
          </dl>
        </div>
      </app-panel>

      <app-form-actions>
        <button
          appButton
          variant="primary"
          type="submit"
          [disabled]="!balanced()"
          [loading]="saver.saving()"
        >
          {{ 'accounting.entry.save' | translate }}
        </button>
        <a appButton variant="ghost" routerLink="/contabilidad">{{
          'common.cancel' | translate
        }}</a>
      </app-form-actions>
    </form>
  `,
})
export class JournalEntryFormPage {
  private readonly api = inject(JournalEntriesService);
  private readonly accountsApi = inject(AccountsService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  private readonly translate = inject(TranslateService);
  private readonly format = injectFormatter();

  protected readonly form = this.fb.group({
    date: [todayIso(), [Validators.required, Validators.pattern(ISO_DATE)]],
    description: ['', [Validators.required, Validators.maxLength(200)]],
    lines: this.fb.array([this.newLine(), this.newLine()]),
  });
  protected readonly saver = new FormSaver(this.form);
  private readonly lines = toSignal(this.form.controls.lines.valueChanges, { initialValue: [] });

  protected readonly sums = computed(() => {
    const sum = (key: 'debit' | 'credit') =>
      this.lines().reduce((total, line) => total + toCents(line[key] ?? ''), 0);
    return { debit: sum('debit'), credit: sum('credit') };
  });
  protected readonly balanced = computed(
    () => this.sums().debit > 0 && this.sums().debit === this.sums().credit,
  );
  protected readonly money = (cents: number) => this.format.money(euros(cents));

  protected readonly query = signal('');
  private readonly accounts = rxResource({
    stream: () =>
      this.accountsApi
        .listAccounts()
        .pipe(map((list) => list.items.filter((account) => !account.archived))),
  });
  protected readonly accountOptions = computed<ComboboxOption[]>(() => {
    const q = this.query().trim().toLowerCase();
    return (this.accounts.hasValue() ? this.accounts.value() : [])
      .map((account) => ({ value: account.id, label: `${account.code} ${account.name}` }))
      .filter((option) => option.label.toLowerCase().includes(q));
  });

  protected newLine() {
    const amount = () => this.fb.control('', Validators.pattern(AMOUNT));
    return this.fb.group({
      accountId: this.fb.control<string | null>(null, Validators.required),
      debit: amount(),
      credit: amount(),
    });
  }

  protected save(): void {
    const { date, description, lines } = this.form.getRawValue();
    const side = (text: string) => (toCents(text) ? euros(toCents(text)) : null);
    this.saver.submit(
      (key) =>
        this.api.createJournalEntry(
          {
            date,
            description: description.trim(),
            lines: lines.map((line) => ({
              accountId: line.accountId!,
              debit: side(line.debit),
              credit: side(line.credit),
            })),
          },
          { 'Idempotency-Key': key },
          { context: handles(409, 422) },
        ),
      (entry) => {
        this.toasts.success(
          this.translate.instant('accounting.entry.saved', { number: entry.number }),
        );
        void this.router.navigate(['/contabilidad/asientos', entry.id]);
      },
    );
  }
}
