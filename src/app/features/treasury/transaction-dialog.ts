import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import {
  FormControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, map, of } from 'rxjs';

import {
  BankAccountsService,
  type BankTransaction,
  type DueItem,
  DueItemsService,
  type ReconciliationInput,
} from '../../api';
import { Session } from '../../core/auth/session';
import { FormMessages } from '../../core/forms/form-messages';
import { FormSaver } from '../../core/forms/form-saver';
import { handles } from '../../core/http/http-context';
import { injectFormatter } from '../../core/i18n/formatter';
import { Button } from '../../ui/button/button';
import { Checkbox } from '../../ui/checkbox/checkbox';
import { Combobox, type ComboboxOption } from '../../ui/combobox/combobox';
import { Dialog, injectDialogClose, injectDialogData } from '../../ui/dialog/dialog';
import { Field } from '../../ui/field/field';
import { Input } from '../../ui/input/input';

/** Lo que se ha hecho con el movimiento; también es la clave del aviso. */
export type TransactionOutcome = 'done' | 'dismissedDone' | 'undone';

const cents = (amount: string) => Math.round(Number(amount) * 100);

/**
 * Un movimiento del banco. Pendiente, se concilia con vencimientos que sumen su importe (Norte propone los que encajan),
 * con una remesa, o se aparta si no es de ninguna factura. Conciliado o apartado, enseña con qué y se puede deshacer.
 */
@Component({
  selector: 'app-transaction-dialog',
  imports: [
    Button,
    Checkbox,
    Combobox,
    Dialog,
    Field,
    FormMessages,
    Input,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-dialog [heading]="format.money(transaction.amount)" [description]="summary">
      <app-form-messages [saver]="saver" />
      @if (detail.isLoading()) {
        <p role="status" class="text-text-2">{{ 'common.loading' | translate }}</p>
      } @else if (detail.hasValue()) {
        @let found = detail.value();
        @if (!pending) {
          @if (transaction.note) {
            <p>{{ transaction.note }}</p>
          }
          @for (match of found.matches; track $index) {
            <p class="flex items-baseline justify-between gap-4">
              <span class="num font-semibold">{{
                match.invoice?.number ?? match.batch?.number
              }}</span>
              <span class="num">{{ format.money(match.amount) }}</span>
            </p>
          }
        } @else if (!canEdit) {
          <p class="text-text-2">{{ 'treasury.transactions.state.pending' | translate }}</p>
        } @else if (dismissing()) {
          <app-field
            [label]="'treasury.transactions.note' | translate"
            [hint]="'treasury.transactions.noteHelp' | translate"
            [error]="saver.errorFor('note')"
          >
            <input appInput [formControl]="form.controls.note" maxlength="200" />
          </app-field>
        } @else {
          @for (batch of found.suggestedBatches; track batch.id) {
            <div class="flex items-center justify-between gap-4 border-y border-border py-2">
              <span>
                <span class="num font-semibold">{{ batch.number }}</span>
                <span class="num block text-small text-text-2">{{
                  'treasury.transactions.batch'
                    | translate: { count: batch.itemCount, date: format.date(batch.chargeDate) }
                }}</span>
              </span>
              <button
                appButton
                size="sm"
                type="button"
                [loading]="saver.saving()"
                [attr.aria-label]="
                  'treasury.transactions.withBatch' | translate: { number: batch.number }
                "
                (click)="reconcile({ batchId: batch.id })"
              >
                {{ 'treasury.transactions.reconcile' | translate }}
              </button>
            </div>
          }
          <fieldset class="flex flex-col gap-3">
            <legend class="mb-2 text-small font-medium">
              {{ 'treasury.transactions.choose' | translate }}
            </legend>
            @if (candidates().length) {
              <ul class="flex flex-col divide-y divide-border border-y border-border">
                @for (item of candidates(); track item.id) {
                  <li>
                    <app-checkbox
                      class="w-full"
                      [checked]="chosen().has(item.id)"
                      (checkedChange)="toggle(item.id, $event)"
                    >
                      <span class="min-w-0 flex-1 py-1.5">
                        <span class="num font-semibold">{{ item.invoice.number }}</span>
                        {{ item.party.name }}
                        <span class="num block text-small text-text-2">{{
                          'treasury.transactions.due'
                            | translate: { date: format.date(item.dueDate) }
                        }}</span>
                      </span>
                      <span class="num">{{ format.money(item.outstanding) }}</span>
                    </app-checkbox>
                  </li>
                }
              </ul>
            } @else {
              <p class="text-text-2">{{ 'treasury.transactions.noSuggestions' | translate }}</p>
            }
            <app-field [label]="'treasury.transactions.other' | translate">
              <app-combobox
                [formControl]="picker"
                [options]="options()"
                [placeholder]="'treasury.dueItems.search' | translate"
                [emptyText]="'treasury.transactions.otherEmpty' | translate"
                [toggleLabel]="'treasury.transactions.otherToggle' | translate"
                (query)="query.set($event)"
                (picked)="addCandidate($event)"
              />
            </app-field>
            <p class="num flex justify-between gap-4 font-semibold" aria-live="polite">
              <span>{{ 'treasury.transactions.chosen' | translate }}</span>
              <span [class.text-ok]="fits()">{{ chosenTotal() }}</span>
            </p>
          </fieldset>
        }
      } @else {
        <p role="alert" class="text-err">{{ 'common.loadError' | translate }}</p>
      }

      <div dialogActions class="contents">
        @if (!pending) {
          <button appButton type="button" variant="ghost" (click)="close()">
            {{ 'ui.dialog.close' | translate }}
          </button>
          @if (canEdit) {
            <button appButton type="button" [loading]="saver.saving()" (click)="undo()">
              {{ 'treasury.transactions.undo' | translate }}
            </button>
          }
        } @else if (canEdit) {
          @if (dismissing()) {
            <button appButton type="button" variant="ghost" (click)="dismissing.set(false)">
              {{ 'common.back' | translate }}
            </button>
            <button
              appButton
              type="button"
              variant="primary"
              [loading]="saver.saving()"
              (click)="dismiss()"
            >
              {{ 'treasury.transactions.dismiss' | translate }}
            </button>
          } @else {
            <button appButton type="button" variant="ghost" (click)="dismissing.set(true)">
              {{ 'treasury.transactions.dismissStart' | translate }}
            </button>
            <button
              appButton
              type="button"
              variant="primary"
              [disabled]="!fits()"
              [loading]="saver.saving()"
              (click)="reconcile({ dueItemIds: chosenIds() })"
            >
              {{ 'treasury.transactions.reconcile' | translate }}
            </button>
          }
        }
      </div>
    </app-dialog>
  `,
})
export class TransactionDialog {
  protected readonly transaction = injectDialogData<BankTransaction>();
  protected readonly close = injectDialogClose<TransactionOutcome>();
  private readonly api = inject(BankAccountsService);
  private readonly dueItems = inject(DueItemsService);
  private readonly translate = inject(TranslateService);
  protected readonly format = injectFormatter();
  protected readonly canEdit = inject(Session).can('treasury:edit');
  protected readonly pending = this.transaction.status === 'pending';
  protected readonly summary = `${this.format.date(this.transaction.operationDate)} · ${this.transaction.concept}`;

  protected readonly form = inject(NonNullableFormBuilder).group({
    note: ['', Validators.maxLength(200)],
  });
  protected readonly saver = new FormSaver(this.form);
  protected readonly dismissing = signal(false);

  protected readonly detail = rxResource({
    stream: () => this.api.getBankTransaction(this.transaction.id),
  });

  /** Un cobro solo casa con vencimientos de cobro y un pago, con los de pago. */
  private readonly direction =
    Number(this.transaction.amount.amount) < 0 ? 'payable' : 'receivable';
  private readonly target = Math.abs(cents(this.transaction.amount.amount));

  private readonly added = signal<DueItem[]>([]);
  protected readonly candidates = computed<DueItem[]>(() => {
    const suggested = this.detail.hasValue() ? this.detail.value().suggestedDueItems : [];
    const known = new Set(suggested.map((item) => item.id));
    return [...suggested, ...this.added().filter((item) => !known.has(item.id))];
  });
  protected readonly chosen = signal<ReadonlySet<string>>(new Set());
  private readonly chosenItems = computed(() =>
    this.candidates().filter((item) => this.chosen().has(item.id)),
  );
  protected readonly chosenIds = computed(() => this.chosenItems().map((item) => item.id));
  private readonly sum = computed(() =>
    this.chosenItems().reduce((total, item) => total + cents(item.outstanding.amount), 0),
  );
  protected readonly chosenTotal = computed(() =>
    this.format.money({ amount: (this.sum() / 100).toFixed(2), currency: 'EUR' }),
  );
  /** Tienen que sumar el importe; con uno solo vale un cobro parcial. El servidor lo vuelve a comprobar. */
  protected readonly fits = computed(
    () =>
      this.chosenItems().length > 0 &&
      (this.sum() === this.target || (this.chosenItems().length === 1 && this.sum() > this.target)),
  );

  protected readonly picker = new FormControl<string | null>(null);
  protected readonly query = signal('');
  private readonly results = rxResource({
    params: () => (this.pending ? this.query() : undefined),
    stream: ({ params }) =>
      this.dueItems
        .listDueItems({
          q: params || undefined,
          status: 'open',
          direction: this.direction,
          limit: 10,
        })
        .pipe(
          map((page) => page.items.filter((item) => !item.batch)),
          catchError(() => of([] as DueItem[])),
        ),
  });
  protected readonly options = computed<ComboboxOption[]>(() => {
    const known = new Set(this.candidates().map((item) => item.id));
    return (this.results.value() ?? [])
      .filter((item) => !known.has(item.id))
      .map((item) => ({
        value: item.id,
        label: `${item.invoice.number} · ${item.party.name}`,
        detail: this.format.money(item.outstanding),
      }));
  });

  constructor() {
    // Si solo un vencimiento encaja con el importe, es ese: queda en confirmar.
    effect(() => {
      const suggested = this.detail.hasValue() ? this.detail.value().suggestedDueItems : [];
      if (suggested.length === 1) {
        this.chosen.set(new Set([suggested[0].id]));
      }
    });
  }

  protected toggle(id: string, checked: boolean | 'indeterminate'): void {
    this.chosen.update((chosen) => {
      const next = new Set(chosen);
      if (checked) {
        next.add(id);
      } else {
        next.delete(id);
      }
      return next;
    });
  }

  protected addCandidate(option: ComboboxOption): void {
    const item = this.results.value()?.find((candidate) => candidate.id === option.value);
    if (item) {
      this.added.update((added) => [...added, item]);
      this.toggle(item.id, true);
    }
    // Al terminar el combobox de escribir lo elegido, se vacía para el siguiente.
    setTimeout(() => {
      this.picker.reset();
      this.query.set('');
    });
  }

  protected reconcile(input: ReconciliationInput): void {
    this.saver.submit(
      (key) =>
        this.api.reconcileBankTransaction(
          this.transaction.id,
          input,
          { 'Idempotency-Key': key },
          { context: handles(409, 422) },
        ),
      () => this.close('done'),
    );
  }

  protected dismiss(): void {
    const note = this.form.getRawValue().note.trim() || null;
    this.saver.submit(
      () =>
        this.api.dismissBankTransaction(
          this.transaction.id,
          { note },
          { context: handles(409, 422) },
        ),
      () => this.close('dismissedDone'),
    );
  }

  protected undo(): void {
    this.saver.submit(
      () => this.api.undoBankTransaction(this.transaction.id, { context: handles(409) }),
      () => this.close('undone'),
    );
  }
}
