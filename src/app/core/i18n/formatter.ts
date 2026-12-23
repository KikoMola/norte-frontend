import { inject } from '@angular/core';

import type { Money } from '../../api';
import { formatDate, formatMoney, formatPercent } from './format';
import { I18n } from './i18n';

/** Formatos en el idioma actual, para usarlos en una plantilla o dentro de un `computed`: dependen de `I18n`. */
export interface Formatter {
  language: () => string;
  money(value: Money): string;
  /** Vacía si no hay fecha. */
  date(value: string | null | undefined): string;
  dateTime(value: string): string;
  percent(value: string): string;
  /** Cantidad del contrato («10.5000») sin ceros de relleno: «10,5». */
  number(value: string): string;
}

export function injectFormatter(): Formatter {
  const i18n = inject(I18n);
  return {
    language: () => i18n.current(),
    money: (value) => formatMoney(value, i18n.current()),
    date: (value) => (value ? formatDate(value, i18n.current()) : ''),
    dateTime: (value) =>
      new Intl.DateTimeFormat(i18n.current(), { dateStyle: 'medium', timeStyle: 'short' }).format(
        new Date(value),
      ),
    percent: (value) => formatPercent(value, i18n.current()),
    number: (value) =>
      new Intl.NumberFormat(i18n.current(), {
        maximumFractionDigits: 4,
        useGrouping: true,
      }).format(Number(value)),
  };
}

/** «120,50» o «120.50» → «120.50», el formato del contrato. */
export const toContractNumber = (value: string) => value.trim().replace(',', '.');

/** «120.50» → «120,50» en español, para rellenar un campo. */
export const toFieldNumber = (value: string, language: string) =>
  language === 'es' ? value.replace('.', ',') : value;

/** Cantidad para un campo, sin ceros de relleno: «8.0000» → «8». */
export const toFieldQuantity = (value: string, language: string) =>
  toFieldNumber(value.includes('.') ? value.replace(/\.?0+$/, '') : value, language);

/** Hoy en la zona del navegador, como fecha del contrato. */
export function todayIso(now = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Suma días a una fecha del contrato. */
export function addDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}
