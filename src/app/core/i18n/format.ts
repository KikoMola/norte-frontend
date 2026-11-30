import type { Money } from '../../api';

/**
 * Importe del contrato ({ amount: "1210.00", currency: "EUR" }) en el formato del idioma: «1.210,00 €». El importe es
 * un string decimal; se convierte a número solo para pintarlo, nunca para calcular.
 */
export function formatMoney(money: Money, language: string): string {
  return new Intl.NumberFormat(language, { style: 'currency', currency: money.currency }).format(
    Number(money.amount),
  );
}

/** Nombre del país en el idioma: «ES» → «España». */
export function countryName(code: string, language: string): string {
  return new Intl.DisplayNames([language], { type: 'region' }).of(code) ?? code;
}
