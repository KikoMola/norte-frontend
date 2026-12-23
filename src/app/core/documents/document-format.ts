import type {
  DocumentTaxLine,
  DocumentTotals,
  FulfilmentStatus,
  InvoicePaymentStatus,
  ProductUnit,
} from '../../api';
import type { BadgeTone } from '../../ui/badge/badge';
import type { TotalsRow } from '../../ui/totals/totals';
import { formatMoney, formatPercent } from '../i18n/format';

type Translate = (key: string, params?: object) => string;

export const UNITS = [
  'unit',
  'hour',
  'day',
  'month',
  'kg',
  'km',
  'm',
  'm2',
  'l',
] as const satisfies readonly ProductUnit[];

/** «Base imponible», «IVA 21 % s/ 240,00 €», «Retención IRPF 15 %» con sus importes (la retención en negativo). */
export function totalsRows(
  document: { taxes: readonly DocumentTaxLine[]; totals: Pick<DocumentTotals, 'base'> },
  translate: Translate,
  language: string,
): TotalsRow[] {
  return [
    {
      label: translate('documents.totals.base'),
      amount: formatMoney(document.totals.base, language),
    },
    ...document.taxes.map((tax) => ({
      label: translate(`documents.totals.${tax.kind}`, {
        rate: formatPercent(tax.rate, language),
        base: formatMoney(tax.base, language),
      }),
      amount: formatMoney(
        tax.kind === 'withholding'
          ? { ...tax.amount, amount: `-${tax.amount.amount}` }
          : tax.amount,
        language,
      ),
    })),
  ];
}

/** Cuánto se ha entregado, recibido o facturado de un pedido. */
export const FULFILMENT_TONES: Record<FulfilmentStatus, BadgeTone> = {
  pending: 'warn',
  partial: 'info',
  done: 'ok',
  not_needed: 'neutral',
};

/** Estado de pago que se enseña: el del contrato, salvo que haya vencido. */
export type SettlementState = InvoicePaymentStatus | 'overdue';

export const SETTLEMENT_TONES: Record<SettlementState, BadgeTone> = {
  paid: 'ok',
  partial: 'info',
  unpaid: 'warn',
  overdue: 'err',
};
