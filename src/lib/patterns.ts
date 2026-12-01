// דפוסים מנתוני הצמיד מול מה שנרשם באפליקציה. תצוגה בלבד: מספרים זה ליד זה, בלי מסקנות.
import { bandAverages } from './band';
import { addDays, dayKey, diffDays } from './dates';
import type { AppData } from './db';
import { weekOf } from './summary';
import type { DayKey } from './types';

export interface WeekRow {
  from: DayKey;
  to: DayKey;
  sleepMin: number | null;
  /** שינוי המשקל בשבוע: השקילה האחרונה בשבוע פחות האחרונה שלפניו */
  weightChange: number | null;
}

/** שעות שינה ממוצעות מול שינוי המשקל, שבוע אחרי שבוע (מהחדש לישן). רק שבועות שיש בהם לפחות אחד מהנתונים. */
export function sleepVsWeight(data: AppData, today: DayKey, weeks = 8): WeekRow[] {
  const out: WeekRow[] = [];
  for (let i = 0; i < weeks; i++) {
    const w = weekOf(addDays(today, -7 * i));
    const inWeek = data.weights.filter((x) => x.date >= w.from && x.date <= w.to);
    const before = [...data.weights].reverse().find((x) => x.date < w.from);
    const last = inWeek.length ? inWeek[inWeek.length - 1].kg : null;
    const base = before?.kg ?? (inWeek.length > 1 ? inWeek[0].kg : null);
    const weightChange = last != null && base != null ? Math.round((last - base) * 10) / 10 : null;
    const sleepMin = bandAverages(data.band, w.from, w.to).sleepMin;
    if (sleepMin == null && weightChange == null) continue;
    out.push({ from: w.from, to: w.to, sleepMin, weightChange });
  }
  return out;
}

export interface AfterInjectionRow {
  /** ימים מאז הזריקה: 0 = יום הזריקה */
  offset: number;
  steps: number | null;
  sleepMin: number | null;
  /** כמה ימים נכנסו לממוצע */
  days: number;
  tags: [string, number][];
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** צעדים ושינה בכל אחד מהימים שאחרי זריקה (ממוצע על כל הזריקות), לצד ההרגשה שדווחה באותו יום */
export function afterInjection(data: AppData): AfterInjectionRow[] {
  const injDays = [...new Set(data.injections.map((i) => dayKey(new Date(i.at))))].sort();
  const steps: number[][] = Array.from({ length: 7 }, () => []);
  const sleep: number[][] = Array.from({ length: 7 }, () => []);
  const tags: Map<string, number>[] = Array.from({ length: 7 }, () => new Map());
  const seen: Set<DayKey>[] = Array.from({ length: 7 }, () => new Set());
  /** היסט היום מהזריקה האחרונה שלפניו (0..6), או null */
  const offsetOf = (day: DayKey): number | null => {
    let last: DayKey | null = null;
    for (const k of injDays) if (k <= day) last = k;
    if (!last) return null;
    const d = diffDays(last, day);
    return d <= 6 ? d : null;
  };
  for (const b of data.band) {
    const o = offsetOf(b.date);
    if (o == null) continue;
    if (b.steps != null) steps[o].push(b.steps);
    if (b.sleep) sleep[o].push(b.sleep.minutes);
    if (b.steps != null || b.sleep) seen[o].add(b.date);
  }
  for (const f of data.feelings) {
    const o = offsetOf(dayKey(new Date(f.at)));
    if (o == null) continue;
    for (const t of f.tags) tags[o].set(t, (tags[o].get(t) ?? 0) + 1);
  }
  const out: AfterInjectionRow[] = [];
  for (let o = 0; o < 7; o++) {
    if (!seen[o].size && !tags[o].size) continue;
    out.push({ offset: o, steps: avg(steps[o]), sleepMin: avg(sleep[o]), days: seen[o].size, tags: [...tags[o].entries()].sort((a, b) => b[1] - a[1]) });
  }
  return out;
}
