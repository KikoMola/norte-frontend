import { describe, expect, it } from 'vitest';

import { parseDate } from '../../ui/date-picker/date-picker';
import { totalsRows } from '../../core/documents/document-format';
import { toContractNumber, toFieldNumber, toFieldQuantity } from '../../core/i18n/formatter';
import { invoiceState } from './invoice-format';

const eur = (amount: string) => ({ amount, currency: 'EUR' });

describe('parseDate (app-date-picker)', () => {
  it('acepta las formas habituales de escribir una fecha', () => {
    expect(parseDate('30/11/2026')).toBe('2026-11-30');
    expect(parseDate('1-12-26')).toBe('2026-12-01');
    expect(parseDate('01.02.2027')).toBe('2027-02-01');
    expect(parseDate(' 2026-11-30 ')).toBe('2026-11-30');
  });

  it('rechaza lo que no es una fecha real', () => {
    expect(parseDate('31/11/2026')).toBeNull();
    expect(parseDate('29/02/2027')).toBeNull();
    expect(parseDate('mañana')).toBeNull();
    expect(parseDate('')).toBeNull();
  });

  it('admite el 29 de febrero de un año bisiesto', () => {
    expect(parseDate('29/02/2028')).toBe('2028-02-29');
  });
});

describe('invoiceState', () => {
  it('distingue borrador, vencida y el estado de cobro', () => {
    expect(invoiceState({ status: 'draft', paymentStatus: 'unpaid', overdue: false })).toBe(
      'draft',
    );
    expect(invoiceState({ status: 'issued', paymentStatus: 'partial', overdue: true })).toBe(
      'overdue',
    );
    expect(invoiceState({ status: 'issued', paymentStatus: 'partial', overdue: false })).toBe(
      'partial',
    );
    expect(invoiceState({ status: 'issued', paymentStatus: 'paid', overdue: false })).toBe('paid');
  });
});

describe('totalsRows', () => {
  it('pone la base, cada impuesto con su base y la retención en negativo', () => {
    const translate = (key: string, params?: object) =>
      params ? `${key} ${JSON.stringify(params)}` : key;
    const rows = totalsRows(
      {
        taxes: [
          { kind: 'vat', rate: '21', base: eur('554.25'), amount: eur('116.39') },
          { kind: 'withholding', rate: '15', base: eur('554.25'), amount: eur('83.14') },
        ],
        totals: { base: eur('554.25') },
      },
      translate,
      'es',
    );
    expect(rows.map((row) => row.amount.replace(/\s/g, ' '))).toEqual([
      '554,25 €',
      '116,39 €',
      '-83,14 €',
    ]);
    expect(rows[1].label).toContain('documents.totals.vat');
    expect(rows[1].label).toContain('554,25');
  });
});

describe('números de los campos', () => {
  it('pasa de la coma del usuario al punto del contrato y al revés', () => {
    expect(toContractNumber(' 10,5 ')).toBe('10.5');
    expect(toContractNumber('45.00')).toBe('45.00');
    expect(toFieldNumber('18.50', 'es')).toBe('18,50');
    expect(toFieldNumber('18.50', 'en')).toBe('18.50');
    expect(toFieldQuantity('10.5000', 'es')).toBe('10,5');
    expect(toFieldQuantity('120', 'es')).toBe('120');
  });
});
