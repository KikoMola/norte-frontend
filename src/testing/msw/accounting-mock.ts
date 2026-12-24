import { HttpResponse, http } from 'msw';

import type {
  Account,
  AccountInput,
  AccountRef,
  AccountUpdateInput,
  AccountingLockInput,
  FiscalYear,
  FiscalYearList,
  JournalEntry,
  JournalEntryInput,
  JournalEntryKind,
} from '../../app/api';
import {
  daysFromToday,
  eur,
  invalid,
  matches,
  now,
  page,
  param,
  problem,
  put,
  stale,
  today,
} from './mock-http';
import { type TradeDb, trade } from './trade-db';

const API = '/api/v1';

/** Contabilidad simulada: el mayor, las sumas y saldos y los resultados se calculan a partir de los asientos. */
interface AccountingDb {
  accounts: Account[];
  entries: JournalEntry[];
  closed: number[];
  lockedUntil: string | null;
}

const states = new WeakMap<TradeDb, AccountingDb>();
function accounting(): AccountingDb {
  const state = states.get(trade()) ?? seed();
  states.set(trade(), state);
  return state;
}

const AUTOMATIC = ['129', '400', '430', '472', '477', '572', '600', '700'];
const CHART: [string, string][] = [
  ['100', 'Capital social'],
  ['129', 'Resultado del ejercicio'],
  ['217', 'Equipos para procesos de información'],
  ['281', 'Amortización acumulada del inmovilizado material'],
  ['400', 'Proveedores'],
  ['430', 'Clientes'],
  ['472', 'Hacienda Pública, IVA soportado'],
  ['476', 'Organismos de la Seguridad Social, acreedores'],
  ['477', 'Hacienda Pública, IVA repercutido'],
  ['570', 'Caja'],
  ['572', 'Bancos'],
  ['600', 'Compras de mercaderías'],
  ['621', 'Arrendamientos y cánones'],
  ['626', 'Servicios bancarios y similares'],
  ['640', 'Sueldos y salarios'],
  ['681', 'Amortización del inmovilizado material'],
  ['700', 'Ventas de mercaderías'],
];

const natureOf = (code: string): Account['nature'] =>
  code.startsWith('6') ? 'expense' : code.startsWith('7') ? 'income' : 'balance';
const toRef = ({ id, code, name }: Account): AccountRef => ({ id, code, name });

function seed(): AccountingDb {
  const state: AccountingDb = {
    accounts: CHART.map(([code, name]) => ({
      id: crypto.randomUUID(),
      code,
      name,
      nature: natureOf(code),
      automatic: AUTOMATIC.includes(code),
      archived: false,
    })),
    entries: [],
    closed: [],
    lockedUntil: null,
  };
  const year = new Date().getFullYear();
  /** Apuntes como [cuenta, importe]: en positivo al debe y en negativo al haber. */
  const add = (
    date: string,
    description: string,
    lines: [string, number][],
    kind: JournalEntryKind = 'automatic',
    extra: Partial<JournalEntry> = {},
  ) =>
    create(
      state,
      date,
      description,
      kind,
      lines.map(([code, amount]) => ({
        account: toRef(state.accounts.find((account) => account.code === code)!),
        debit: Math.max(amount, 0),
        credit: Math.max(-amount, 0),
      })),
      extra,
    );
  add(
    `${year - 1}-01-10`,
    'Aportación de capital',
    [
      ['572', 12_000],
      ['100', -12_000],
    ],
    'manual',
  );
  add(`${year - 1}-05-20`, 'Factura emitida', [
    ['430', 9_680],
    ['700', -8_000],
    ['477', -1_680],
  ]);
  add(`${year - 1}-06-20`, 'Cobro de factura', [
    ['572', 9_680],
    ['430', -9_680],
  ]);
  add(`${year - 1}-09-30`, 'Compra de mercancía', [
    ['600', 3_000],
    ['472', 630],
    ['400', -3_630],
  ]);
  add(
    `${year}-01-15`,
    'Alquiler del local',
    [
      ['621', 900],
      ['572', -900],
    ],
    'manual',
  );
  add(`${year}-01-20`, 'Pago a proveedor', [
    ['400', 3_630],
    ['572', -3_630],
  ]);
  add(`${year}-01-25`, 'Factura emitida', [
    ['430', 6_050],
    ['700', -5_000],
    ['477', -1_050],
  ]);
  for (const invoice of trade().supplierInvoices.filter(({ status }) => status === 'registered')) {
    const base = Number(invoice.totals.base.amount);
    const vat = Number(invoice.totals.vat.amount);
    add(
      invoice.issueDate,
      `Factura ${invoice.supplierNumber} de ${invoice.supplier.name}`,
      [
        ['600', base],
        ['472', vat],
        ['400', -(base + vat)],
      ],
      'automatic',
      { source: { kind: 'supplier_invoice', id: invoice.id } },
    );
  }
  add(
    daysFromToday(-3),
    'Comisión del banco',
    [
      ['626', 4.5],
      ['572', -4.5],
    ],
    'manual',
  );
  return state;
}

function create(
  state: AccountingDb,
  date: string,
  description: string,
  kind: JournalEntryKind,
  lines: { account: AccountRef; debit: number; credit: number }[],
  extra: Partial<JournalEntry> = {},
): JournalEntry {
  const year = date.slice(0, 4);
  const count = state.entries.filter((entry) => entry.date.startsWith(year)).length;
  const entry: JournalEntry = {
    id: crypto.randomUUID(),
    number: `A${year}-${String(count + 1).padStart(5, '0')}`,
    date,
    kind,
    description,
    total: eur(lines.reduce((sum, line) => sum + line.debit, 0)),
    lines: lines.map((line) => ({ ...line, debit: eur(line.debit), credit: eur(line.credit) })),
    source: null,
    reverses: null,
    reversedBy: null,
    createdAt: now(),
    ...extra,
  };
  state.entries.push(entry);
  return entry;
}

interface Movement {
  entry: JournalEntry;
  code: string;
  debit: number;
  credit: number;
}
/** Los apuntes por fecha, sin regularización, cierre ni apertura. */
const movements = (): Movement[] =>
  accounting()
    .entries.filter((entry) => !['regularization', 'closing', 'opening'].includes(entry.kind))
    .sort((a, b) => a.date.localeCompare(b.date) || a.number.localeCompare(b.number))
    .flatMap((entry) =>
      entry.lines.map((line) => ({
        entry,
        code: line.account.code,
        debit: Number(line.debit.amount),
        credit: Number(line.credit.amount),
      })),
    );
const net = (list: Movement[]) => list.reduce((sum, { debit, credit }) => sum + debit - credit, 0);
const total = (list: Movement[], key: 'debit' | 'credit') =>
  list.reduce((sum, movement) => sum + movement[key], 0);

function periodOf(request: Request) {
  const year = today().slice(0, 4);
  return {
    from: param(request, 'from') ?? `${year}-01-01`,
    to: param(request, 'to') ?? `${year}-12-31`,
  };
}
/** Ingresos y gastos empiezan de cero cada ejercicio; el resultado de los anteriores está en la 129. */
function openingOf(account: Account, from: string): number {
  const before = movements().filter(({ entry }) => entry.date < from);
  const thisYear = `${from.slice(0, 4)}-01-01`;
  if (account.nature !== 'balance') {
    return net(before.filter(({ entry, code }) => code === account.code && entry.date >= thisYear));
  }
  const own = net(before.filter(({ code }) => code === account.code));
  return account.code === '129'
    ? own + net(before.filter(({ entry, code }) => /^[67]/.test(code) && entry.date < thisYear))
    : own;
}

function fiscalYears(): FiscalYearList {
  const state = accounting();
  const years = [...new Set(state.entries.map((entry) => Number(entry.date.slice(0, 4))))];
  return {
    lockedUntil: state.lockedUntil,
    items: years
      .sort((a, b) => b - a)
      .map((year): FiscalYear => ({
        year,
        from: `${year}-01-01`,
        to: `${year}-12-31`,
        closed: state.closed.includes(year),
        result: eur(
          -net(
            movements().filter(
              ({ entry, code }) => entry.date.startsWith(String(year)) && /^[67]/.test(code),
            ),
          ),
        ),
        entryCount: state.entries.filter((entry) => entry.date.startsWith(String(year))).length,
      })),
  };
}

const isLocked = (date: string) =>
  date <= (accounting().lockedUntil ?? '') || accounting().closed.includes(+date.slice(0, 4));
const notFound = () => problem(404, 'resource.not_found', 'No encontrado');

export const accountingHandlers = [
  http.get(`${API}/accounts`, () =>
    HttpResponse.json({
      items: [...accounting().accounts].sort((a, b) => a.code.localeCompare(b.code)),
    }),
  ),
  http.post<never, AccountInput>(`${API}/accounts`, async ({ request }) => {
    const { code, name } = await request.json();
    if (!/^[1-7]\d{2,9}$/.test(code)) {
      return invalid({ field: 'code', code: 'account.code.invalid' });
    }
    if (accounting().accounts.some((account) => account.code === code)) {
      return problem(409, 'account.code.duplicate', 'Ya hay una cuenta con ese código');
    }
    const account: Account = {
      id: crypto.randomUUID(),
      code,
      name,
      nature: natureOf(code),
      automatic: false,
      archived: false,
    };
    accounting().accounts.push(account);
    return trade().versions.respond(account, 201);
  }),
  http.get(`${API}/accounts/:id`, ({ params }) => {
    const account = accounting().accounts.find(({ id }) => id === params['id']);
    return account ? trade().versions.respond(account) : notFound();
  }),
  http.put<{ id: string }, AccountUpdateInput>(
    `${API}/accounts/:id`,
    async ({ params, request }) => {
      const { versions } = trade();
      if (versions.isStale(request, params.id)) {
        return stale();
      }
      const account = accounting().accounts.find(({ id }) => id === params.id)!;
      const { name, archived = false } = await request.json();
      versions.bump(account.id);
      return versions.respond(put(accounting().accounts, { ...account, name, archived }));
    },
  ),
  http.get(`${API}/accounts/:id/ledger`, ({ params, request }) => {
    const account = accounting().accounts.find(({ id }) => id === params['id']);
    if (!account) {
      return notFound();
    }
    const { from, to } = periodOf(request);
    const own = movements().filter(
      ({ entry, code }) => code === account.code && entry.date >= from && entry.date <= to,
    );
    const opening = openingOf(account, from);
    let balance = opening;
    return HttpResponse.json({
      account: toRef(account),
      from,
      to,
      opening: eur(opening),
      debit: eur(total(own, 'debit')),
      credit: eur(total(own, 'credit')),
      rows: own.map(({ entry, debit, credit }) => ({
        entry: { id: entry.id, number: entry.number },
        date: entry.date,
        description: entry.description,
        debit: eur(debit),
        credit: eur(credit),
        balance: eur((balance += debit - credit)),
      })),
      balance: eur(opening + net(own)),
    });
  }),

  http.get(`${API}/journal-entries`, ({ request }) => {
    const kind = param(request, 'kind') ?? 'all';
    return page(
      request,
      accounting()
        .entries.filter(
          (entry) =>
            (kind === 'all' ||
              (kind === 'manual') === ['manual', 'reversal'].includes(entry.kind)) &&
            matches(request, entry.number, entry.description),
        )
        .sort((a, b) => b.date.localeCompare(a.date) || b.number.localeCompare(a.number)),
    );
  }),
  http.post<never, JournalEntryInput>(`${API}/journal-entries`, async ({ request }) => {
    const { date, description, lines } = await request.json();
    const state = accounting();
    if (isLocked(date)) {
      return invalid({ field: 'date', code: 'journal_entry.date.locked' });
    }
    const entry = create(
      state,
      date,
      description,
      'manual',
      lines.map((line) => ({
        account: toRef(state.accounts.find(({ id }) => id === line.accountId)!),
        debit: Number(line.debit?.amount ?? 0),
        credit: Number(line.credit?.amount ?? 0),
      })),
    );
    return HttpResponse.json(entry, { status: 201 });
  }),
  http.get(`${API}/journal-entries/:id`, ({ params }) => {
    const entry = accounting().entries.find(({ id }) => id === params['id']);
    return entry ? HttpResponse.json(entry) : notFound();
  }),
  http.post(`${API}/journal-entries/:id/reverse`, ({ params }) => {
    const state = accounting();
    const entry = state.entries.find(({ id }) => id === params['id'])!;
    const reversal = create(
      state,
      isLocked(entry.date) ? today() : entry.date,
      `Anulación de ${entry.number}`,
      'reversal',
      entry.lines.map((line) => ({
        account: line.account,
        debit: Number(line.credit.amount),
        credit: Number(line.debit.amount),
      })),
      { reverses: { id: entry.id, number: entry.number } },
    );
    entry.reversedBy = { id: reversal.id, number: reversal.number };
    return HttpResponse.json(reversal, { status: 201 });
  }),

  http.get(`${API}/trial-balance`, ({ request }) => {
    const { from, to } = periodOf(request);
    const inPeriod = movements().filter(({ entry }) => entry.date >= from && entry.date <= to);
    const rows = [...accounting().accounts]
      .sort((a, b) => a.code.localeCompare(b.code))
      .map((account) => {
        const own = inPeriod.filter(({ code }) => code === account.code);
        const opening = openingOf(account, from);
        return { account, own, opening };
      })
      .filter(({ own, opening }) => own.length > 0 || Math.abs(opening) > 0.004);
    const income = -net(inPeriod.filter(({ code }) => code.startsWith('7')));
    const expenses = net(inPeriod.filter(({ code }) => code.startsWith('6')));
    return HttpResponse.json({
      from,
      to,
      rows: rows.map(({ account, own, opening }) => ({
        account: toRef(account),
        opening: eur(opening),
        debit: eur(total(own, 'debit')),
        credit: eur(total(own, 'credit')),
        balance: eur(opening + net(own)),
      })),
      debit: eur(total(inPeriod, 'debit')),
      credit: eur(total(inPeriod, 'credit')),
      income: eur(income),
      expenses: eur(expenses),
      result: eur(income - expenses),
    });
  }),
  http.get(`${API}/fiscal-years`, () => HttpResponse.json(fiscalYears())),
  http.post(`${API}/fiscal-years/:year/close`, ({ params }) => {
    const state = accounting();
    const year = Number(params['year']);
    if (state.closed.includes(year)) {
      return problem(409, 'fiscal_year.closed', 'El ejercicio ya está cerrado');
    }
    create(state, `${year}-12-31`, `Regularización de ${year}`, 'regularization', []);
    create(state, `${year}-12-31`, `Cierre de ${year}`, 'closing', []);
    create(state, `${year + 1}-01-01`, `Apertura de ${year + 1}`, 'opening', []);
    state.closed.push(year);
    return HttpResponse.json(fiscalYears());
  }),
  http.put<never, AccountingLockInput>(`${API}/accounting-lock`, async ({ request }) => {
    accounting().lockedUntil = (await request.json()).lockedUntil ?? null;
    return HttpResponse.json(fiscalYears());
  }),
];
