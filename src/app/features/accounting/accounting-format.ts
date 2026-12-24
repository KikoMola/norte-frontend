import type { FiscalYear } from '../../api';
import { toContractNumber } from '../../core/i18n/formatter';

export interface Period {
  from: string;
  to: string;
}

const utc = (date: string) => new Date(`${date}T00:00:00Z`);
const iso = (date: Date) => date.toISOString().slice(0, 10);

/** El trimestre `quarter` (0 a 3) de un ejercicio, que no siempre empieza en enero. */
export function quarterOf(year: Period, quarter: number): Period {
  const start = utc(year.from);
  const month = start.getUTCMonth() + quarter * 3;
  return {
    from: iso(new Date(Date.UTC(start.getUTCFullYear(), month, 1))),
    to: iso(new Date(Date.UTC(start.getUTCFullYear(), month + 3, 0))),
  };
}

/** Los últimos días de los `count` meses anteriores a `today`, del más reciente al más antiguo. */
export function lastMonthEnds(today: string, count: number): string[] {
  const date = utc(today);
  return Array.from({ length: count }, (_, index) =>
    iso(new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() - index, 0))),
  );
}

/** Un importe escrito («1.250,40» o vacío) en céntimos, para sumar sin errores de redondeo. */
export function toCents(text: string): number {
  const amount = Number(toContractNumber(text) || 0);
  return Number.isFinite(amount) ? Math.round(amount * 100) : 0;
}

export const euros = (cents: number) => ({ amount: (cents / 100).toFixed(2), currency: 'EUR' });

/** Se puede cerrar el ejercicio que ya ha terminado, si los anteriores están cerrados. */
export const canClose = (year: FiscalYear, all: readonly FiscalYear[], today: string) =>
  !year.closed && year.to < today && !all.some((other) => other.year < year.year && !other.closed);
