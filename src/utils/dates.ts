import type { DateKey, WeightUnit } from '../types/rep';

const KG_TO_LB = 2.2046226218;

const SHORT_MONTHS = [
  'JAN',
  'FEB',
  'MAR',
  'APR',
  'MAY',
  'JUN',
  'JUL',
  'AUG',
  'SEP',
  'OCT',
  'NOV',
  'DEC',
] as const;

const SHORT_WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'] as const;

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

/**
 * Format a Date as a local YYYY-MM-DD key (never uses UTC toISOString shift).
 */
export function toDateKey(date: Date): DateKey {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/**
 * Parse a local YYYY-MM-DD key at local noon to avoid DST boundary issues.
 */
export function fromDateKey(key: DateKey): Date {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, (month ?? 1) - 1, day ?? 1, 12, 0, 0, 0);
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12, 0, 0, 0);
  next.setDate(next.getDate() + days);
  return next;
}

/**
 * Returns the Monday (local noon) of the ISO Mon–Sun week containing `date`.
 */
export function getMondayOfWeek(date: Date): Date {
  const day = date.getDay(); // 0 = Sun, 1 = Mon, ...
  const diff = day === 0 ? -6 : 1 - day;
  return addDays(date, diff);
}

export function getWeekDates(weekStartMonday: Date): Date[] {
  return Array.from({ length: 7 }, (_, i) => addDays(weekStartMonday, i));
}

export function formatWeekRangeLabel(weekDates: Date[]): string {
  if (weekDates.length === 0) return '';
  const first = weekDates[0];
  const last = weekDates[weekDates.length - 1];
  const firstMonth = SHORT_MONTHS[first.getMonth()];
  const lastMonth = SHORT_MONTHS[last.getMonth()];
  if (first.getFullYear() === last.getFullYear()) {
    if (first.getMonth() === last.getMonth()) {
      return `${firstMonth} ${first.getFullYear()}`;
    }
    return `${firstMonth} – ${lastMonth} ${first.getFullYear()}`;
  }
  return `${firstMonth} ${first.getFullYear()} – ${lastMonth} ${last.getFullYear()}`;
}

export function formatShortDateLabel(dateKey: DateKey): string {
  const date = fromDateKey(dateKey);
  return `${SHORT_WEEKDAYS[date.getDay()]}, ${SHORT_MONTHS[date.getMonth()]} ${date.getDate()}`;
}

export function getWeekdayShort(date: Date): string {
  return SHORT_WEEKDAYS[date.getDay()];
}

export function kgToLb(kg: number): number {
  return kg * KG_TO_LB;
}

export function lbToKg(lb: number): number {
  return lb / KG_TO_LB;
}

export function roundToOneDecimal(val: number): number {
  return Math.round(val * 10) / 10;
}

export function toDisplayWeight(kg: number, unit: WeightUnit): number {
  return roundToOneDecimal(unit === 'lb' ? kgToLb(kg) : kg);
}

export function formatWeight(kg: number, unit: WeightUnit): string {
  return toDisplayWeight(kg, unit).toFixed(1);
}
