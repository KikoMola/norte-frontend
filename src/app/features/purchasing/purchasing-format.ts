import type { PurchaseOrderStatus, SupplierInvoiceSummary } from '../../api';
import type { BadgeTone } from '../../ui/badge/badge';

export const ORDER_TONES: Record<PurchaseOrderStatus, BadgeTone> = {
  draft: 'neutral',
  sent: 'info',
  completed: 'ok',
  cancelled: 'neutral',
};

/** Estado que se enseña de una factura recibida: borrador, anulada o, ya registrada, cómo va su pago. */
export type SupplierInvoiceState = 'draft' | 'voided' | 'unpaid' | 'partial' | 'paid' | 'overdue';

export function supplierInvoiceState(
  invoice: Pick<SupplierInvoiceSummary, 'status' | 'paymentStatus' | 'overdue'>,
): SupplierInvoiceState {
  if (invoice.status !== 'registered') {
    return invoice.status;
  }
  return invoice.overdue ? 'overdue' : invoice.paymentStatus;
}

export const SUPPLIER_INVOICE_TONES: Record<SupplierInvoiceState, BadgeTone> = {
  draft: 'neutral',
  voided: 'neutral',
  unpaid: 'warn',
  partial: 'info',
  paid: 'ok',
  overdue: 'err',
};
