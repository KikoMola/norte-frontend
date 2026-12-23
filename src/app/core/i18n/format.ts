import type { Money } from '../../api';

/**
 * Importe del contrato ({ amount: "1210.00", currency: "EUR" }) en el formato del idioma: «1.210,00 €». El importe es
 * un string decimal; se convierte a número solo para pintarlo, nunca para calcular. El punto de millar va siempre
 * (en español Intl lo omite con cuatro cifras): en una columna, «3.400,00 €» y «18.400,00 €» se comparan de un vistazo.
 */
export function formatMoney(money: Money, language: string): string {
  return new Intl.NumberFormat(language, {
    style: 'currency',
    currency: money.currency,
    useGrouping: true,
  }).format(Number(money.amount));
}

/** Nombre del país en el idioma: «ES» → «España». */
export function countryName(code: string, language: string): string {
  return new Intl.DisplayNames([language], { type: 'region' }).of(code) ?? code;
}

/** Porcentaje del contrato («5.2») en el formato del idioma: «5,2 %». Solo para pintarlo. */
export function formatPercent(value: string, language: string): string {
  return new Intl.NumberFormat(language, { style: 'percent', maximumFractionDigits: 4 }).format(
    Number(value) / 100,
  );
}

/** Fecha del contrato («2012-09-01», sin hora) en el formato del idioma: «1 sept 2012». */
export function formatDate(date: string, language: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeZone: 'UTC' }).format(
    new Date(Date.UTC(year, month - 1, day)),
  );
}
