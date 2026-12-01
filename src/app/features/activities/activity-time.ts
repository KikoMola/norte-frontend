/**
 * Fechas y horas de las actividades (paso 2.7). El contrato usa instantes en UTC; la interfaz trabaja con el día y la
 * hora locales del navegador, que en una pyme coinciden con la zona de la empresa.
 */

const pad = (value: number) => String(value).padStart(2, '0');

/** Día local de un instante o de una fecha: «2026-12-01». */
export function localDate(value: Date | string): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Hora local de un instante: «09:30». */
export function localTime(instant: string): string {
  const date = new Date(instant);
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Instante UTC de un día y una hora locales. */
export function toInstant(day: string, time: string): string {
  const [year, month, date] = day.split('-').map(Number);
  const [hours, minutes] = time.split(':').map(Number);
  return new Date(year!, month! - 1, date!, hours ?? 0, minutes ?? 0).toISOString();
}

/** Lunes de la semana del día dado («2026-12-03» → «2026-11-30»). */
export function weekStart(day: string): string {
  const [year, month, date] = day.split('-').map(Number);
  const value = new Date(year!, month! - 1, date!);
  const offset = (value.getDay() + 6) % 7;
  value.setDate(value.getDate() - offset);
  return localDate(value);
}

export function addDays(day: string, days: number): string {
  const [year, month, date] = day.split('-').map(Number);
  return localDate(new Date(year!, month! - 1, date! + days));
}

/** «1 dic 2026, 9:30» en el idioma. */
export function formatWhen(instant: string, language: string): string {
  return new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(instant),
  );
}

/** «9:30» en el idioma. */
export function formatTime(instant: string, language: string): string {
  return new Intl.DateTimeFormat(language, { timeStyle: 'short' }).format(new Date(instant));
}

/** «lun 30 nov» en el idioma, para la cabecera de un día de la agenda. */
export function formatDay(day: string, language: string): string {
  const [year, month, date] = day.split('-').map(Number);
  return new Intl.DateTimeFormat(language, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(new Date(year!, month! - 1, date!));
}

/** Recordatorios que se ofrecen, en minutos antes de la hora. */
export const REMINDERS = { none: null, atTime: 0, '15m': 15, '1h': 60, '1d': 1440 } as const;
export type ReminderChoice = keyof typeof REMINDERS;

/** Qué opción corresponde a un recordatorio guardado; si no es ninguna conocida, la más cercana anterior. */
export function reminderChoice(dueAt: string, remindAt: string | null | undefined): ReminderChoice {
  if (!remindAt) {
    return 'none';
  }
  const minutes = Math.round((new Date(dueAt).getTime() - new Date(remindAt).getTime()) / 60000);
  const match = (Object.entries(REMINDERS) as [ReminderChoice, number | null][]).find(
    ([, value]) => value === minutes,
  );
  return match?.[0] ?? 'atTime';
}

export function remindAtFor(dueAt: string, choice: ReminderChoice): string | null {
  const minutes = REMINDERS[choice];
  return minutes === null
    ? null
    : new Date(new Date(dueAt).getTime() - minutes * 60000).toISOString();
}
