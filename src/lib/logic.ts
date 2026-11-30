import { addDays, dayKey, diffDays, weekdayOf } from './dates';
import type { DayKey, Injection, Settings, Side, Weight } from './types';

/** מרחק מינימלי בימים בין זריקה לזריקה הבאה, כדי שזריקה שהוקדמה/התאחרה ביום-יומיים לא תגרור יעד למחרת */
export const MIN_GAP_DAYS = 4;

export function opposite(s: Side): Side {
  return s === 'left' ? 'right' : 'left';
}

/** היום הקרוב (כולל from) שחל ביום השבוע המבוקש */
export function nextWeekdayOnOrAfter(from: DayKey, weekday: number): DayKey {
  const delta = (weekday - weekdayOf(from) + 7) % 7;
  return addDays(from, delta);
}

/**
 * הזריקה הבאה = יום הזריקה הקרוב שבהגדרות אחרי הזריקה האחרונה.
 * בלי זריקה קודמת — יום הזריקה הקרוב מהיום (כולל היום).
 */
export function nextInjectionDate(
  lastInjection: DayKey | null,
  weekday: number,
  today: DayKey,
): DayKey {
  if (!lastInjection) return nextWeekdayOnOrAfter(today, weekday);
  return nextWeekdayOnOrAfter(addDays(lastInjection, MIN_GAP_DAYS), weekday);
}

export function lastInjectionOf(injections: Injection[]): Injection | null {
  let last: Injection | null = null;
  for (const i of injections) if (!last || i.at > last.at) last = i;
  return last;
}

export function lastInjectionDay(
  injections: Injection[],
  seed: DayKey | null,
): DayKey | null {
  const last = lastInjectionOf(injections);
  return last ? dayKey(new Date(last.at)) : seed;
}

/** צד מוצע = ההפך מהזריקה האחרונה. רוטציה כבויה — תמיד צד ההתחלה. */
export function suggestedSide(
  injections: Injection[],
  s: Pick<Settings, 'rotation' | 'startSide'>,
): Side {
  if (!s.rotation) return s.startSide;
  const last = lastInjectionOf(injections);
  return last ? opposite(last.side) : s.startSide;
}

export interface Countdown {
  next: DayKey;
  /** ימים עד הזריקה: 0 = היום, שלילי = באיחור */
  days: number;
  /** 0..1 להתקדמות הטבעת */
  progress: number;
}

export function countdown(
  lastInjection: DayKey | null,
  weekday: number,
  today: DayKey,
): Countdown {
  const next = nextInjectionDate(lastInjection, weekday, today);
  const days = diffDays(today, next);
  const total = lastInjection ? Math.max(1, diffDays(lastInjection, next)) : 7;
  const progress = Math.min(1, Math.max(0, 1 - days / total));
  return { next, days, progress };
}

export interface PenState {
  dosesPerPen: number;
  dosesLeft: number;
  pensAtHome: number;
}

export interface PenResult extends PenState {
  /** נשארה מנה אחת ואין עטים בבית */
  lastDoseAlert: boolean;
}

/** כל זריקה מורידה מנה. ב-0 עם עטים בבית: מוריד עט ומאפס לעט מלא. */
export function consumeDose(p: PenState): PenResult {
  let dosesLeft = Math.max(0, p.dosesLeft - 1);
  let pensAtHome = Math.max(0, p.pensAtHome);
  if (dosesLeft === 0 && pensAtHome > 0) {
    pensAtHome -= 1;
    dosesLeft = p.dosesPerPen;
  }
  return {
    dosesPerPen: p.dosesPerPen,
    dosesLeft,
    pensAtHome,
    lastDoseAlert: dosesLeft === 1 && pensAtHome === 0,
  };
}

export function sortedWeights(ws: Weight[]): Weight[] {
  return [...ws].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/** האם kg הוא שיא חדש (נמוך מכל שקילה קודמת וממשקל ההתחלה) */
export function isNewRecord(ws: Weight[], startKg: number | null, w: Weight): boolean {
  const others = ws.filter((x) => x.date !== w.date).map((x) => x.kg);
  if (startKg != null) others.push(startKg);
  if (others.length === 0) return false;
  return w.kg < Math.min(...others) - 1e-9;
}
