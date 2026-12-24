import type { BankTransactionStatus, DueItem } from '../../api';
import type { BadgeTone } from '../../ui/badge/badge';

/** «ES9121000418450200051332» → «ES91 2100 0418 4502 0005 1332». */
export const formatIban = (iban: string) => iban.replace(/(.{4})(?=.)/g, '$1 ');

/** IBAN escrito de cualquier manera, como lo espera el contrato. */
export const toContractIban = (iban: string) => iban.replace(/\s/g, '').toUpperCase();

export const TRANSACTION_TONES: Record<BankTransactionStatus, BadgeTone> = {
  pending: 'warn',
  reconciled: 'ok',
  dismissed: 'neutral',
};

export type DueState = 'settled' | 'overdue' | 'batch' | 'pending';

export function dueState(item: Pick<DueItem, 'outstanding' | 'overdue' | 'batch'>): DueState {
  if (Number(item.outstanding.amount) === 0) {
    return 'settled';
  }
  return item.batch ? 'batch' : item.overdue ? 'overdue' : 'pending';
}

export const DUE_TONES: Record<DueState, BadgeTone> = {
  settled: 'ok',
  overdue: 'err',
  batch: 'info',
  pending: 'neutral',
};

/** Ruta de la factura de un vencimiento. */
export const invoiceRoute = (item: Pick<DueItem, 'direction' | 'invoice'>) => [
  item.direction === 'receivable' ? '/facturas' : '/facturas-recibidas',
  item.invoice.id,
];
