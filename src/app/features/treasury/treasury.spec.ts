import { describe, expect, it } from 'vitest';

import { dueState, formatIban, invoiceRoute, toContractIban } from './treasury-format';

const eur = (amount: string) => ({ amount, currency: 'EUR' });

describe('treasury-format', () => {
  it('escribe el IBAN en grupos de cuatro y lo manda junto', () => {
    expect(formatIban('ES9121000418450200051332')).toBe('ES91 2100 0418 4502 0005 1332');
    expect(toContractIban(' es91 2100 0418 4502 0005 1332 ')).toBe('ES9121000418450200051332');
  });

  it('un vencimiento en remesa no se da por vencido, y uno pagado manda sobre todo', () => {
    const batch = { id: 'r', number: 'RE-1' };
    expect(dueState({ outstanding: eur('10.00'), overdue: false })).toBe('pending');
    expect(dueState({ outstanding: eur('10.00'), overdue: true })).toBe('overdue');
    expect(dueState({ outstanding: eur('10.00'), overdue: true, batch })).toBe('batch');
    expect(dueState({ outstanding: eur('0.00'), overdue: false, batch })).toBe('settled');
  });

  it('lleva a la factura emitida o a la recibida', () => {
    const invoice = { id: 'f1', number: 'F1' };
    expect(invoiceRoute({ direction: 'receivable', invoice })).toEqual(['/facturas', 'f1']);
    expect(invoiceRoute({ direction: 'payable', invoice })).toEqual(['/facturas-recibidas', 'f1']);
  });
});
