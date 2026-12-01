import type { BadgeTone } from '../../ui/badge/badge';
import type { Invoice, InvoiceSummary, InvoiceTaxLine, Money } from '../../api';
import type { TotalsRow } from '../../ui/totals/totals';
import { formatMoney, formatPercent } from '../../core/i18n/format';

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

/** «Base imponible», «IVA 21 % s/ 240,00 €», «Retención IRPF 15 %» con sus importes (la retención en negativo). */
export function totalsRows(
  invoice: Pick<Invoice, 'taxes' | 'totals'>,
  translate: (key: string, params?: object) => string,
  language: string,
): TotalsRow[] {
  const money = (value: Money) => formatMoney(value, language);
  const rows: TotalsRow[] = [
    { label: translate('invoices.totals.base'), amount: money(invoice.totals.base) },
  ];
  for (const tax of invoice.taxes) {
    rows.push({ label: taxLabel(tax, translate, language), amount: taxAmount(tax, language) });
  }
  return rows;
}

function taxLabel(
  tax: InvoiceTaxLine,
  translate: (key: string, params?: object) => string,
  language: string,
): string {
  return translate(`invoices.totals.${tax.kind}`, {
    rate: formatPercent(tax.rate, language),
    base: formatMoney(tax.base, language),
  });
}

function taxAmount(tax: InvoiceTaxLine, language: string): string {
  const amount =
    tax.kind === 'withholding' ? { ...tax.amount, amount: `-${tax.amount.amount}` } : tax.amount;
  return formatMoney(amount, language);
}

/** «120,50» o «120.50» → «120.50», el formato del contrato. */
export const toContractNumber = (value: string) => value.trim().replace(',', '.');

/** «120.50» → «120,50» en español, para rellenar un campo. */
export const toFieldNumber = (value: string, language: string) =>
  language === 'es' ? value.replace('.', ',') : value;
