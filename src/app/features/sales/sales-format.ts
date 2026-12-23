import type { QuoteSummary, SalesOrderStatus } from '../../api';
import type { BadgeTone } from '../../ui/badge/badge';

/** Estado que se enseña de un presupuesto: el suyo, salvo que haya caducado sin respuesta. */
export type QuoteState = QuoteSummary['status'] | 'expired';

export const quoteState = (quote: Pick<QuoteSummary, 'status' | 'expired'>): QuoteState =>
  quote.expired ? 'expired' : quote.status;

export const QUOTE_TONES: Record<QuoteState, BadgeTone> = {
  draft: 'neutral',
  sent: 'info',
  accepted: 'ok',
  rejected: 'err',
  expired: 'warn',
};

export const ORDER_TONES: Record<SalesOrderStatus, BadgeTone> = {
  confirmed: 'info',
  completed: 'ok',
  cancelled: 'neutral',
};
