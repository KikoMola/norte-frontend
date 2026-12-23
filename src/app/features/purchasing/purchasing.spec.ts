import { describe, expect, it } from 'vitest';

import { supplierInvoiceState } from './purchasing-format';

describe('supplierInvoiceState', () => {
  it('sin registrar manda su estado; registrada, cómo va el pago', () => {
    const invoice = { status: 'registered', paymentStatus: 'partial', overdue: false } as const;
    expect(supplierInvoiceState({ ...invoice, status: 'draft' })).toBe('draft');
    expect(supplierInvoiceState({ ...invoice, status: 'voided' })).toBe('voided');
    expect(supplierInvoiceState(invoice)).toBe('partial');
    expect(supplierInvoiceState({ ...invoice, overdue: true })).toBe('overdue');
  });
});
