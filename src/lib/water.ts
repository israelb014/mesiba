import { addDays, atTime, dayKey } from './dates';
import { drinksMl, isDrink } from './fluids';
import type { DayKey, Drink, FoodEntry } from './types';

export const QUIET_END = '07:00';
export const QUIET_START = '22:00';
export const MIN_SINCE_DRINK_MS = 30 * 60000;

const mins = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};
const minsOf = (d: Date) => d.getHours() * 60 + d.getMinutes();

/** שעות שקט: מותר לשלוח רק בין 07:00 ל-22:00 (כולל הקצוות) */
export function isQuiet(t: Date): boolean {
  const m = minsOf(t);
  return m < mins(QUIET_END) || m > mins(QUIET_START);
}

interface WaterData {
  drinks: Drink[];
  foods: FoodEntry[];
}

/** סך השתייה ביום: מים שנרשמו + משקאות מיומן האוכל */
export function waterOfDay(data: WaterData, day: DayKey): number {
  let ml = 0;
  for (const d of data.drinks) if (dayKey(new Date(d.at)) === day) ml += d.ml;
  return ml + drinksMl(data.foods.filter((f) => f.date === day));
}

/** סך שתייה לכל יום שיש בו רישום */
export function waterByDay(data: WaterData): Map<DayKey, number> {
  const out = new Map<DayKey, number>();
  for (const d of data.drinks) {
    const k = dayKey(new Date(d.at));
    out.set(k, (out.get(k) ?? 0) + d.ml);
  }
  for (const f of data.foods) if (isDrink(f)) out.set(f.date, (out.get(f.date) ?? 0) + (Number(f.grams) || 0));
  return out;
}

export function lastDrinkAt(data: WaterData): number | null {
  let last: number | null = null;
  for (const d of data.drinks) if (last == null || d.at > last) last = d.at;
  for (const f of data.foods) if (isDrink(f) && (last == null || f.at > last)) last = f.at;
  return last;
}

/** כמה היא אמורה לשתות עד השעה t לפי קצב אחיד בין from ל-to */
export function expectedMl(goalMl: number, from: string, to: string, t: Date): number {
  const a = mins(from);
  const b = mins(to);
  if (b <= a) return 0;
  const f = Math.min(1, Math.max(0, (minsOf(t) - a) / (b - a)));
  return goalMl * f;
}

/** משבצות התזכורת של יום אחד: from, from+every, ... עד to */
export function reminderSlots(day: DayKey, from: string, to: string, everyMin: number): Date[] {
  const out: Date[] = [];
  const step = Math.max(15, everyMin);
  for (let m = mins(from); m <= mins(to); m += step) {
    const d = atTime(day, '00:00');
    d.setMinutes(m);
    out.push(d);
  }
  return out;
}

export interface WaterReminderInput {
  on: boolean;
  slot: Date;
  totalMl: number;
  goalMl: number;
  from: string;
  to: string;
  lastDrinkAt: number | null;
  /** החלון החסום (שבת/חג) שהמשבצת נופלת בו, אם יש */
  blocked: boolean;
}

/**
 * תזכורת שתייה נשלחת רק אם היא מאחורי הקצב היחסי לאותה שעה,
 * לא שתתה בחצי השעה האחרונה, לא בשעות השקט ולא בשבת/חג.
 * אותה לוגיקה ממומשת גם בצד הנייטיב (WaterReminders), שם היא רצה בזמן אמת.
 */
export function waterReminderDue(i: WaterReminderInput): boolean {
  if (!i.on || i.blocked || isQuiet(i.slot)) return false;
  const m = minsOf(i.slot);
  if (m < mins(i.from) || m > mins(i.to)) return false;
  if (i.totalMl >= expectedMl(i.goalMl, i.from, i.to, i.slot)) return false;
  if (i.lastDrinkAt != null && i.slot.getTime() - i.lastDrinkAt < MIN_SINCE_DRINK_MS) return false;
  return true;
}

/** המשבצת הבאה אחרי now (היום או מחר) */
export function nextSlot(now: Date, from: string, to: string, everyMin: number): Date {
  const today = dayKey(now);
  for (const d of [today, addDays(today, 1)]) {
    for (const s of reminderSlots(d, from, to, everyMin)) if (s.getTime() > now.getTime()) return s;
  }
  return reminderSlots(addDays(today, 2), from, to, everyMin)[0];
}

export function fmtLiters(ml: number): string {
  return (ml / 1000).toFixed(1);
}
