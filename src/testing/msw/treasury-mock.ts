import { HttpResponse, http } from 'msw';

import type {
  BankAccount,
  BankAccountInput,
  BankTransaction,
  BankTransactionDetail,
  BankTransactionMatch,
  DirectDebitBatch,
  DirectDebitBatchInput,
  DirectDebitBatchSummary,
  DirectDebitMandate,
  DirectDebitMandateInput,
  DueItem,
  InvoicePaymentInput,
  PartyRef,
  PaymentMeans,
  ReconciliationInput,
} from '../../app/api';
import { db } from './db';
import {
  daysFromToday,
  eur,
  invalid,
  matches,
  now,
  page,
  param,
  pdf,
  problem,
  put,
  stale,
  today,
} from './mock-http';
import { type TradeDb, nextNumber, partyOf, settleSupplierInvoice, trade } from './trade-db';

const API = '/api/v1';

/**
 * Tesorería simulada. Los pagos salen de las facturas de proveedor simuladas (se liquidan allí); los cobros son propios,
 * porque las facturas emitidas empiezan vacías en los mocks.
 */
interface Receivable {
  id: string;
  number: string;
  party: PartyRef;
  dueDate: string;
  amount: number;
  paid: number;
  means: PaymentMeans;
}
interface Transaction extends BankTransaction {
  accountId: string;
  matches: (BankTransactionMatch & { dueItemId?: string })[];
}
type Account = Omit<BankAccount, 'balance' | 'pendingTransactions'>;
interface TreasuryDb {
  receivables: Receivable[];
  accounts: Account[];
  transactions: Transaction[];
  mandates: DirectDebitMandate[];
  batches: DirectDebitBatch[];
}

/** Va con el estado de compras y ventas: al reiniciarse uno, se reinicia el otro. */
const states = new WeakMap<TradeDb, TreasuryDb>();
export function treasury(): TreasuryDb {
  const state = states.get(trade()) ?? seed();
  states.set(trade(), state);
  return state;
}

function seed(): TreasuryDb {
  const party = (name: string) =>
    partyOf(
      db.companies.find((company) => company.name.startsWith(name))?.id ?? db.companies[0].id,
    );
  const year = new Date().getFullYear();
  let count = 0;
  const receivable = (
    customer: PartyRef,
    days: number,
    amount: number,
    means: PaymentMeans = 'transfer',
  ): Receivable => ({
    id: crypto.randomUUID(),
    number: `F${year}-${String(101 + count++).padStart(5, '0')}`,
    party: customer,
    dueDate: daysFromToday(days),
    amount,
    paid: 0,
    means,
  });
  const acme = party('Acme');
  const globex = party('Globex');
  const ebro = party('Talleres');
  const account = (name: string, iban: string, opening: number, creditorId?: string): Account => ({
    id: crypto.randomUUID(),
    name,
    iban,
    bic: null,
    creditorId: creditorId ?? null,
    openingBalance: eur(opening),
    openingDate: daysFromToday(-60),
    archived: false,
    createdAt: now(),
    updatedAt: now(),
  });
  const main = account(
    'Cuenta principal',
    'ES9121000418450200051332',
    18_240.5,
    'ES12000B12345674',
  );
  const state: TreasuryDb = {
    receivables: [
      receivable(globex, -12, 1_815),
      receivable(acme, -4, 942.35),
      receivable(ebro, 5, 484, 'direct_debit'),
      receivable(acme, 9, 2_650.4),
      receivable(ebro, 12, 726, 'direct_debit'),
      receivable(globex, 24, 3_327.5),
      receivable(acme, 38, 1_210),
    ],
    accounts: [main, account('Cuenta de impuestos', 'ES7921000813610123456789', 3_000)],
    transactions: [],
    mandates: [
      {
        id: crypto.randomUUID(),
        company: ebro,
        reference: 'EBRO-2026-1',
        iban: 'ES6000491500051234567892',
        signedOn: daysFromToday(-200),
        active: true,
        createdAt: now(),
      },
    ],
    batches: [],
  };
  const transaction = (
    days: number,
    amount: number,
    concept: string,
    extra: Partial<Transaction> = {},
  ) =>
    state.transactions.push({
      id: crypto.randomUUID(),
      accountId: main.id,
      operationDate: daysFromToday(days),
      valueDate: daysFromToday(days),
      amount: eur(amount),
      concept,
      status: 'pending',
      note: null,
      matches: [],
      ...extra,
    });
  transaction(-1, 1_815, 'TRANSF. GLOBEX LEVANTE FRA PENDIENTE');
  transaction(-2, -664.29, 'TRANSF. A DISTRIBUCIONES TURIA');
  transaction(-3, -4.5, 'COMISION MANTENIMIENTO');
  transaction(-8, -1_120, 'SEGURIDAD SOCIAL', { status: 'dismissed', note: 'Seguros sociales' });
  return state;
}

function dueItems(): DueItem[] {
  const state = treasury();
  const hasMandate = (companyId: string) =>
    state.mandates.some((mandate) => mandate.active && mandate.company.id === companyId);
  const batchOf = (id: string) => {
    const batch = state.batches.find(
      (candidate) =>
        candidate.status === 'open' && candidate.items.some((item) => item.dueItemId === id),
    );
    return batch ? { id: batch.id, number: batch.number } : null;
  };
  const collect = state.receivables.map((item): DueItem => {
    const left = item.amount - item.paid;
    return {
      id: item.id,
      direction: 'receivable',
      invoice: { id: item.id, number: item.number },
      party: item.party,
      dueDate: item.dueDate,
      amount: eur(item.amount),
      outstanding: eur(left),
      means: item.means,
      overdue: left > 0.004 && item.dueDate < today(),
      hasMandate: hasMandate(item.party.id),
      batch: batchOf(item.id),
    };
  });
  const pay = trade()
    .supplierInvoices.filter((invoice) => invoice.status === 'registered')
    .flatMap((invoice) => {
      // Lo pagado cubre primero el vencimiento más antiguo.
      let paid = Number(invoice.totals.paid.amount);
      return invoice.dues.map((due, index): DueItem => {
        const covered = Math.min(paid, Number(due.amount.amount));
        paid -= covered;
        const left = Number(due.amount.amount) - covered;
        return {
          id: `${invoice.id}~${index}`,
          direction: 'payable',
          invoice: { id: invoice.id, number: invoice.number },
          party: invoice.supplier,
          dueDate: due.date,
          amount: due.amount,
          outstanding: eur(left),
          means: 'transfer',
          overdue: left > 0.004 && due.date < today(),
          hasMandate: false,
          batch: null,
        };
      });
    });
  return [...collect, ...pay].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}
const left = (item: DueItem) => Number(item.outstanding.amount);

/** Registra el cobro o el pago; con importe negativo lo deshace. */
function settle(id: string, amount: number, paidOn: string): void {
  const receivable = treasury().receivables.find((item) => item.id === id);
  if (receivable) {
    receivable.paid = +(receivable.paid + amount).toFixed(2);
    return;
  }
  const state = trade();
  const invoice = state.supplierInvoices.find((candidate) => candidate.id === id.split('~')[0])!;
  const payment = {
    id: crypto.randomUUID(),
    paidOn,
    amount: eur(amount),
    paymentMethodId: null,
    note: null,
  };
  state.versions.bump(invoice.id);
  put(
    state.supplierInvoices,
    settleSupplierInvoice({
      ...invoice,
      payments:
        amount > 0
          ? [...invoice.payments, payment]
          : invoice.payments.filter((existing) => Number(existing.amount.amount) !== -amount),
    }),
  );
}

const inAccount = (id: string) =>
  treasury().transactions.filter((transaction) => transaction.accountId === id);
const toAccount = (account: Account): BankAccount => ({
  ...account,
  balance: eur(
    inAccount(account.id).reduce(
      (sum, transaction) => sum + Number(transaction.amount.amount),
      Number(account.openingBalance.amount),
    ),
  ),
  pendingTransactions: inAccount(account.id).filter(({ status }) => status === 'pending').length,
});
const toTransaction = ({
  accountId: _account,
  matches: _matches,
  ...transaction
}: Transaction): BankTransaction => transaction;
const toSummary = (batch: DirectDebitBatch): DirectDebitBatchSummary => ({
  id: batch.id,
  number: batch.number,
  status: batch.status,
  chargeDate: batch.chargeDate,
  total: batch.total,
  itemCount: batch.items.length,
  returnedCount: batch.items.filter((item) => item.returned).length,
});

function toDetail(transaction: Transaction): BankTransactionDetail {
  const amount = Number(transaction.amount.amount);
  const pending = transaction.status === 'pending';
  return {
    transaction: toTransaction(transaction),
    bankAccountId: transaction.accountId,
    matches: transaction.matches.map(({ dueItemId: _id, ...match }) => match),
    suggestedDueItems: pending
      ? dueItems().filter(
          (item) =>
            !item.batch &&
            item.direction === (amount > 0 ? 'receivable' : 'payable') &&
            left(item) === Math.abs(amount),
        )
      : [],
    suggestedBatches: pending
      ? treasury()
          .batches.filter((batch) => Number(batch.total.amount) === amount)
          .map(toSummary)
      : [],
  };
}

/** Los movimientos de un extracto Norma 43: registro 22 (movimiento) y sus 23 (conceptos). */
function parseStatement(content: string) {
  const lines = content.split(/\r?\n/);
  if (!lines[0].startsWith('11')) {
    return null;
  }
  const date = (text: string) => `20${text.slice(0, 2)}-${text.slice(2, 4)}-${text.slice(4, 6)}`;
  const found: { date: string; valueDate: string; amount: number; concept: string }[] = [];
  for (const line of lines) {
    if (line.startsWith('22')) {
      const sign = line[27] === '1' ? -1 : 1;
      found.push({
        date: date(line.slice(10, 16)),
        valueDate: date(line.slice(16, 22)),
        amount: (sign * Number(line.slice(28, 42))) / 100,
        concept: 'Movimiento',
      });
    } else if (line.startsWith('23') && found.length) {
      found[found.length - 1].concept = line.slice(4).replace(/\s+/g, ' ').trim();
    }
  }
  return found;
}

function accountError(body: BankAccountInput, id?: string) {
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(body.iban)) {
    return invalid({ field: 'iban', code: 'iban.invalid' });
  }
  return treasury().accounts.some((account) => account.id !== id && account.iban === body.iban)
    ? problem(409, 'bank_account.iban.duplicate', 'Ya hay una cuenta con ese IBAN')
    : null;
}
const accountFrom = (body: BankAccountInput, base: Pick<Account, 'id' | 'createdAt'>): Account => ({
  ...base,
  name: body.name,
  iban: body.iban,
  bic: body.bic ?? null,
  creditorId: body.creditorId ?? null,
  openingBalance: eur(body.openingBalance.amount),
  openingDate: body.openingDate,
  archived: body.archived ?? false,
  updatedAt: now(),
});
const notFound = () => problem(404, 'resource.not_found', 'No encontrado');

export const treasuryHandlers = [
  http.get(`${API}/treasury/forecast`, ({ request }) => {
    const open = dueItems().filter((item) => left(item) > 0);
    const sum = (items: DueItem[], direction: DueItem['direction']) =>
      items
        .filter((item) => item.direction === direction)
        .reduce((total, item) => total + left(item), 0);
    const overdue = open.filter((item) => item.overdue);
    let balance = treasury()
      .accounts.filter((account) => !account.archived)
      .reduce((total, account) => total + Number(toAccount(account).balance.amount), 0);
    const start = balance;
    const weeks = Array.from({ length: Number(param(request, 'weeks') ?? 8) }, (_, index) => {
      const from = daysFromToday(index * 7);
      const to = daysFromToday(index * 7 + 6);
      const due = open.filter(
        (item) => item.dueDate <= to && (index === 0 || item.dueDate >= from),
      );
      const receivable = sum(due, 'receivable');
      const payable = sum(due, 'payable');
      balance += receivable - payable;
      return {
        from,
        to,
        receivable: eur(receivable),
        payable: eur(payable),
        balance: eur(balance),
      };
    });
    return HttpResponse.json({
      balance: eur(start),
      overdueReceivable: eur(sum(overdue, 'receivable')),
      overduePayable: eur(sum(overdue, 'payable')),
      weeks,
    });
  }),
  http.get(`${API}/due-items`, ({ request }) => {
    const status = param(request, 'status') ?? 'open';
    const direction = param(request, 'direction') ?? 'all';
    return page(
      request,
      dueItems().filter(
        (item) =>
          (direction === 'all' || item.direction === direction) &&
          (status === 'all' ||
            (status === 'settled'
              ? left(item) === 0
              : left(item) > 0 && (status === 'open' || item.overdue))) &&
          matches(request, item.invoice.number, item.party.name),
      ),
    );
  }),
  http.post<{ id: string }, InvoicePaymentInput>(
    `${API}/due-items/:id/settle`,
    async ({ params, request }) => {
      const body = await request.json();
      const item = dueItems().find(({ id }) => id === params.id)!;
      if (Number(body.amount.amount) > left(item)) {
        return invalid({ field: 'amount', code: 'payment.amount.exceeds' });
      }
      settle(item.id, Number(body.amount.amount), body.paidOn);
      return HttpResponse.json(dueItems().find(({ id }) => id === params.id));
    },
  ),

  http.get(`${API}/bank-accounts`, () =>
    HttpResponse.json({ items: treasury().accounts.map(toAccount) }),
  ),
  http.post<never, BankAccountInput>(`${API}/bank-accounts`, async ({ request }) => {
    const body = await request.json();
    const error = accountError(body);
    if (error) {
      return error;
    }
    const account = accountFrom(body, { id: crypto.randomUUID(), createdAt: now() });
    treasury().accounts.push(account);
    return trade().versions.respond(toAccount(account), 201);
  }),
  http.get(`${API}/bank-accounts/:id`, ({ params }) => {
    const account = treasury().accounts.find(({ id }) => id === params['id']);
    return account ? trade().versions.respond(toAccount(account)) : notFound();
  }),
  http.put<{ id: string }, BankAccountInput>(
    `${API}/bank-accounts/:id`,
    async ({ params, request }) => {
      const { versions } = trade();
      if (versions.isStale(request, params.id)) {
        return stale();
      }
      const body = await request.json();
      const error = accountError(body, params.id);
      if (error) {
        return error;
      }
      const account = treasury().accounts.find(({ id }) => id === params.id)!;
      versions.bump(account.id);
      return versions.respond(toAccount(put(treasury().accounts, accountFrom(body, account))));
    },
  ),
  http.get<{ id: string }>(`${API}/bank-accounts/:id/transactions`, ({ params, request }) => {
    const status = param(request, 'status') ?? 'all';
    return page(
      request,
      inAccount(params.id)
        .filter((transaction) => status === 'all' || transaction.status === status)
        .sort((a, b) => b.operationDate.localeCompare(a.operationDate))
        .map(toTransaction),
    );
  }),
  http.post<{ id: string }, { content: string }>(
    `${API}/bank-accounts/:id/statements`,
    async ({ params, request }) => {
      const parsed = parseStatement((await request.json()).content);
      if (!parsed) {
        return invalid({ field: 'content', code: 'bank_statement.invalid' });
      }
      const key = (date: string, amount: number, concept: string) => `${date}|${amount}|${concept}`;
      const known = new Set(
        inAccount(params.id).map((transaction) =>
          key(transaction.operationDate, Number(transaction.amount.amount), transaction.concept),
        ),
      );
      const fresh = parsed.filter(
        ({ date, amount, concept }) => !known.has(key(date, amount, concept)),
      );
      treasury().transactions.push(
        ...fresh.map((line): Transaction => ({
          id: crypto.randomUUID(),
          accountId: params.id,
          operationDate: line.date,
          valueDate: line.valueDate,
          amount: eur(line.amount),
          concept: line.concept,
          status: 'pending',
          note: null,
          matches: [],
        })),
      );
      return HttpResponse.json({ imported: fresh.length, skipped: parsed.length - fresh.length });
    },
  ),
  http.get(`${API}/bank-transactions/:id`, ({ params }) => {
    const transaction = treasury().transactions.find(({ id }) => id === params['id']);
    return transaction ? HttpResponse.json(toDetail(transaction)) : notFound();
  }),
  http.post<{ id: string }, ReconciliationInput>(
    `${API}/bank-transactions/:id/reconcile`,
    async ({ params, request }) => {
      const body = await request.json();
      const state = treasury();
      const transaction = state.transactions.find(({ id }) => id === params.id)!;
      const amount = Math.abs(Number(transaction.amount.amount));
      const direction = Number(transaction.amount.amount) < 0 ? 'payable' : 'receivable';
      const batch = state.batches.find(({ id }) => id === body.batchId);
      if (batch) {
        settleBatch(batch);
        transaction.matches = [
          { direction, batch: { id: batch.id, number: batch.number }, amount: batch.total },
        ];
      } else {
        const chosen = dueItems().filter((item) => body.dueItemIds?.includes(item.id));
        const total = +chosen.reduce((sum, item) => sum + left(item), 0).toFixed(2);
        if (total !== amount && !(chosen.length === 1 && total > amount)) {
          return invalid({ field: 'dueItemIds', code: 'validation' });
        }
        transaction.matches = chosen.map((item) => ({
          direction,
          invoice: item.invoice,
          amount: eur(Math.min(left(item), amount)),
          dueItemId: item.id,
        }));
        for (const match of transaction.matches) {
          settle(match.dueItemId!, Number(match.amount.amount), transaction.operationDate);
        }
      }
      transaction.status = 'reconciled';
      return HttpResponse.json(toDetail(transaction));
    },
  ),
  http.post<{ id: string }, { note?: string | null }>(
    `${API}/bank-transactions/:id/dismiss`,
    async ({ params, request }) => {
      const transaction = treasury().transactions.find(({ id }) => id === params.id)!;
      transaction.note = (await request.json()).note ?? null;
      transaction.status = 'dismissed';
      return HttpResponse.json(toDetail(transaction));
    },
  ),
  http.post(`${API}/bank-transactions/:id/undo`, ({ params }) => {
    const transaction = treasury().transactions.find(({ id }) => id === params['id'])!;
    for (const match of transaction.matches) {
      if (match.dueItemId) {
        settle(match.dueItemId, -Number(match.amount.amount), transaction.operationDate);
      }
    }
    Object.assign(transaction, { status: 'pending', note: null, matches: [] });
    return HttpResponse.json(toDetail(transaction));
  }),

  http.get(`${API}/direct-debit-mandates`, () => HttpResponse.json({ items: treasury().mandates })),
  http.post<never, DirectDebitMandateInput>(`${API}/direct-debit-mandates`, async ({ request }) => {
    const body = await request.json();
    const state = treasury();
    if (state.mandates.some((mandate) => mandate.reference === body.reference)) {
      return problem(409, 'mandate.reference.duplicate', 'Ya hay un mandato con esa referencia');
    }
    state.mandates = state.mandates.map((mandate) =>
      mandate.company.id === body.companyId ? { ...mandate, active: false } : mandate,
    );
    const mandate: DirectDebitMandate = {
      id: crypto.randomUUID(),
      company: partyOf(body.companyId),
      reference: body.reference,
      iban: body.iban,
      signedOn: body.signedOn,
      active: true,
      createdAt: now(),
    };
    state.mandates.unshift(mandate);
    return HttpResponse.json(mandate, { status: 201 });
  }),
  http.post(`${API}/direct-debit-mandates/:id/revoke`, ({ params }) => {
    const mandate = treasury().mandates.find(({ id }) => id === params['id'])!;
    return HttpResponse.json(put(treasury().mandates, { ...mandate, active: false }));
  }),

  http.get(`${API}/direct-debit-batches`, ({ request }) =>
    page(request, treasury().batches.map(toSummary).reverse()),
  ),
  http.post<never, DirectDebitBatchInput>(`${API}/direct-debit-batches`, async ({ request }) => {
    const body = await request.json();
    if (body.chargeDate < today()) {
      return invalid({ field: 'chargeDate', code: 'batch.charge_date.past' });
    }
    const chosen = dueItems().filter((item) => body.dueItemIds.includes(item.id));
    const account = treasury().accounts.find(({ id }) => id === body.bankAccountId)!;
    const batch: DirectDebitBatch = {
      id: crypto.randomUUID(),
      number: nextNumber(trade(), 'RE'),
      status: 'open',
      bankAccount: { id: account.id, name: account.name },
      chargeDate: body.chargeDate,
      total: eur(chosen.reduce((sum, item) => sum + left(item), 0)),
      items: chosen.map((item) => ({
        dueItemId: item.id,
        invoice: item.invoice,
        customer: item.party,
        amount: item.outstanding,
        returned: false,
      })),
      createdAt: now(),
    };
    treasury().batches.push(batch);
    return HttpResponse.json(batch, { status: 201 });
  }),
  http.get(`${API}/direct-debit-batches/:id`, ({ params }) => {
    const batch = treasury().batches.find(({ id }) => id === params['id']);
    return batch ? HttpResponse.json(batch) : notFound();
  }),
  http.delete(`${API}/direct-debit-batches/:id`, ({ params }) => {
    const state = treasury();
    state.batches = state.batches.filter(({ id }) => id !== params['id']);
    return new HttpResponse(null, { status: 204 });
  }),
  http.get(`${API}/direct-debit-batches/:id/file`, ({ params }) => pdf(`${params['id']}.xml`)),
  http.post(`${API}/direct-debit-batches/:id/settle`, ({ params }) => {
    const batch = treasury().batches.find(({ id }) => id === params['id'])!;
    settleBatch(batch);
    return HttpResponse.json(batch);
  }),
  http.post(`${API}/direct-debit-batches/:id/items/:dueItemId/return`, ({ params }) => {
    const batch = treasury().batches.find(({ id }) => id === params['id'])!;
    const item = batch.items.find(({ dueItemId }) => dueItemId === params['dueItemId'])!;
    item.returned = true;
    settle(item.dueItemId, -Number(item.amount.amount), batch.chargeDate);
    return HttpResponse.json(batch);
  }),
];

function settleBatch(batch: DirectDebitBatch): void {
  if (batch.status === 'settled') {
    return;
  }
  batch.status = 'settled';
  for (const item of batch.items) {
    settle(item.dueItemId, Number(item.amount.amount), batch.chargeDate);
  }
}
