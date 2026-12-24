import { describe, expect, it } from 'vitest';

import { canClose, euros, lastMonthEnds, quarterOf, toCents } from './accounting-format';

const eur = (amount: string) => ({ amount, currency: 'EUR' });
const year = (year: number, closed = false) => ({
  year,
  from: `${year}-01-01`,
  to: `${year}-12-31`,
  closed,
  result: eur('0.00'),
  entryCount: 1,
});

describe('accounting-format', () => {
  it('parte el ejercicio en trimestres, también si no empieza en enero', () => {
    expect(quarterOf(year(2026), 0)).toEqual({ from: '2026-01-01', to: '2026-03-31' });
    expect(quarterOf(year(2026), 3)).toEqual({ from: '2026-10-01', to: '2026-12-31' });
    const september = { from: '2025-09-01', to: '2026-08-31' };
    expect(quarterOf(september, 1)).toEqual({ from: '2025-12-01', to: '2026-02-28' });
  });

  it('propone los últimos fines de mes, sin el que está en curso', () => {
    expect(lastMonthEnds('2026-03-31', 3)).toEqual(['2026-02-28', '2026-01-31', '2025-12-31']);
  });

  it('suma en céntimos lo que se escribe', () => {
    expect(toCents('1250,40')).toBe(125040);
    expect(toCents('')).toBe(0);
    expect(toCents('abc')).toBe(0);
    expect(toCents('0,1') + toCents('0,2')).toBe(toCents('0,3'));
    expect(euros(125040)).toEqual(eur('1250.40'));
  });

  it('solo se cierra un ejercicio terminado y con los anteriores cerrados', () => {
    const years = [year(2026), year(2025), year(2024)];
    expect(canClose(years[0], years, '2026-12-24')).toBe(false);
    expect(canClose(years[1], years, '2026-12-24')).toBe(false);
    expect(canClose(years[2], years, '2026-12-24')).toBe(true);
    expect(canClose(year(2024, true), years, '2026-12-24')).toBe(false);
  });
});
