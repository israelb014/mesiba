import type { DayKey } from './types';

const p2 = (n: number) => String(n).padStart(2, '0');

export function dayKey(d: Date): DayKey {
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
}

export function fromDayKey(k: DayKey): Date {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(k: DayKey, n: number): DayKey {
  const d = fromDayKey(k);
  d.setDate(d.getDate() + n);
  return dayKey(d);
}

/** הפרש בימים שלמים: b פחות a */
export function diffDays(a: DayKey, b: DayKey): number {
  const da = fromDayKey(a);
  const db = fromDayKey(b);
  return Math.round(
    (Date.UTC(db.getFullYear(), db.getMonth(), db.getDate()) -
      Date.UTC(da.getFullYear(), da.getMonth(), da.getDate())) /
      86400000,
  );
}

export function weekdayOf(k: DayKey): number {
  return fromDayKey(k).getDay();
}

/** תאריך ושעה מקומיים מתוך מפתח יום ו-HH:MM */
export function atTime(k: DayKey, hhmm: string): Date {
  const [h, m] = hhmm.split(':').map(Number);
  const d = fromDayKey(k);
  d.setHours(h, m, 0, 0);
  return d;
}

export function timeOf(d: Date): string {
  return `${p2(d.getHours())}:${p2(d.getMinutes())}`;
}

/** DD.MM.YY */
export function fmtDate(v: DayKey | Date | number): string {
  const d = typeof v === 'string' ? fromDayKey(v) : new Date(v);
  return `${p2(d.getDate())}.${p2(d.getMonth() + 1)}.${p2(d.getFullYear() % 100)}`;
}

/** DD.MM */
export function fmtDayMonth(v: DayKey): string {
  const d = fromDayKey(v);
  return `${p2(d.getDate())}.${p2(d.getMonth() + 1)}`;
}

export function fmtKg(n: number): string {
  return n.toFixed(1);
}

export function fmtDose(n: number): string {
  return String(n);
}
