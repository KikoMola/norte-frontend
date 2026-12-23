import type { BadgeTone } from '../../ui/badge/badge';
import type { InvoiceSummary } from '../../api';

/** Estado que se enseña de una factura: borrador, cobrada, cobrada en parte, pendiente o vencida. */
export type InvoiceState = 'draft' | 'paid' | 'partial' | 'unpaid' | 'overdue';

export function invoiceState(
  invoice: Pick<InvoiceSummary, 'status' | 'paymentStatus' | 'overdue'>,
): InvoiceState {
  if (invoice.status === 'draft') {
    return 'draft';
  }
  if (invoice.overdue) {
    return 'overdue';
  }
  return invoice.paymentStatus;
}

export const STATE_TONES: Record<InvoiceState, BadgeTone> = {
  draft: 'neutral',
  paid: 'ok',
  partial: 'info',
  unpaid: 'warn',
  overdue: 'err',
};
