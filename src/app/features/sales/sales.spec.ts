import { describe, expect, it } from 'vitest';

import { quoteState } from './sales-format';

describe('quoteState', () => {
  it('un presupuesto abierto pasado de fecha se ve caducado; cerrado, manda su estado', () => {
    expect(quoteState({ status: 'sent', expired: true })).toBe('expired');
    expect(quoteState({ status: 'sent', expired: false })).toBe('sent');
    expect(quoteState({ status: 'accepted', expired: false })).toBe('accepted');
  });
});
