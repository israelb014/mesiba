import { addDays, dayKey, diffDays, weekdayOf } from './dates';
import { nextInjectionDate } from './logic';
import type { DayKey, Drink, FoodEntry, Injection, Settings, Weight } from './types';
import { waterByDay } from './water';

export type StreakKind = 'weigh' | 'water' | 'meals' | 'inject';
export const STREAK_KINDS: StreakKind[] = ['weigh', 'water', 'meals', 'inject'];
export const STREAK_LABEL: Record<StreakKind, string> = {
  weigh: 'שקילה יומית',
  water: 'עמידה ביעד מים',
  meals: 'רישום ארוחות',
  inject: 'זריקות בזמן',
};
/** איך הרצף נקרא בתוך משפט: "{n} ימים של …" */
export const STREAK_WHAT: Record<StreakKind, string> = {
  weigh: 'שקילות',
  water: 'מים',
  meals: 'רישום ארוחות',
  inject: 'זריקות בזמן',
};
/** אבני דרך של רצף: עליהן חוגגים, ויום לפניהן מזכירים */
export const STREAK_MARKS = [3, 5, 7, 10, 14, 21, 30, 50, 75, 100, 150, 200, 300, 365];

export interface Streak {
  current: number;
  best: number;
  doneToday: boolean;
}

/**
 * רצף יומי. יום מדולג (שבת, חג, או יום שלא נדרש) לא שובר רצף ולא נדרש;
 * אם בכל זאת נעשה בו — הוא נספר. היום עצמו לא שובר רצף כל עוד לא נגמר.
 */
export function dayStreak(done: Set<DayKey>, today: DayKey, skip: (k: DayKey) => boolean): Streak {
  let first: DayKey | null = null;
  for (const k of done) if (first == null || k < first) first = k;
  if (first == null || first > today) return { current: 0, best: 0, doneToday: false };
  let run = 0;
  let best = 0;
  for (let k = first; k <= today; k = addDays(k, 1)) {
    if (done.has(k)) run++;
    else if (k === today || skip(k)) continue;
    else run = 0;
    if (run > best) best = run;
  }
  return { current: run, best, doneToday: done.has(today) };
}

/** זריקה "בזמן": 5 עד 9 ימים אחרי הקודמת (כך שהקדמה לפני שבת/חג לא שוברת רצף) */
const onTime = (gap: number) => gap >= 5 && gap <= 9;

export function injectStreak(injections: Injection[], weekday: number, today: DayKey): Streak {
  const days = [...new Set(injections.map((i) => dayKey(new Date(i.at))))].sort();
  if (!days.length) return { current: 0, best: 0, doneToday: false };
  let run = 1;
  let best = 1;
  for (let i = 1; i < days.length; i++) {
    run = onTime(diffDays(days[i - 1], days[i])) ? run + 1 : 1;
    if (run > best) best = run;
  }
  const last = days[days.length - 1];
  const due = nextInjectionDate(last, weekday, today);
  if (diffDays(due, today) > 1) run = 0; // עבר יותר מיום מאז שהגיע הזמן
  return { current: run, best, doneToday: last === today };
}

export interface StreakData {
  settings: Settings;
  injections: Injection[];
  weights: Weight[];
  drinks: Drink[];
  foods: FoodEntry[];
}

export function doneDays(data: StreakData, kind: Exclude<StreakKind, 'inject'>): Set<DayKey> {
  if (kind === 'weigh') return new Set(data.weights.map((w) => w.date));
  if (kind === 'meals') return new Set(data.foods.map((f) => f.date));
  const out = new Set<DayKey>();
  for (const [k, ml] of waterByDay(data)) if (ml >= data.settings.waterGoalMl) out.add(k);
  return out;
}

export function allStreaks(data: StreakData, today: DayKey, rest: Set<DayKey>): Record<StreakKind, Streak> {
  const isRest = (k: DayKey) => rest.has(k) || weekdayOf(k) === 6;
  const weighDays = data.settings.weighDays;
  return {
    weigh: dayStreak(doneDays(data, 'weigh'), today, (k) => isRest(k) || !weighDays.includes(weekdayOf(k))),
    water: dayStreak(doneDays(data, 'water'), today, isRest),
    meals: dayStreak(doneDays(data, 'meals'), today, isRest),
    inject: injectStreak(data.injections, data.settings.injWeekday, today),
  };
}
