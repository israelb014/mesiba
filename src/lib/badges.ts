import { dayKey, diffDays } from './dates';
import type { AppData } from './db';
import { allStreaks, doneDays } from './streaks';
import type { DayKey } from './types';

export interface BadgeStats {
  injections: number;
  injectStreakBest: number;
  bothSides: boolean;
  drinks: number;
  waterDays: number;
  waterStreakBest: number;
  weighIns: number;
  weighStreakBest: number;
  kgLost: number;
  goalReached: boolean;
  pensFinished: number;
  hasBackup: boolean;
  foodEntries: number;
  mealsStreakBest: number;
  fullMealDay: boolean;
  barcodeScans: number;
  favorites: number;
  feelings: number;
  shares: number;
  daysIn: number;
}

export interface Badge {
  id: string;
  name: string;
  how: string;
  icon: 'needle' | 'drop' | 'scale' | 'star' | 'pen' | 'shield' | 'fork' | 'heart' | 'share' | 'disco' | 'scan' | 'flag';
}

interface Def extends Badge {
  test: (s: BadgeStats) => boolean;
}

const DEFS: Def[] = [
  { id: 'inj1', name: 'הדקירה הראשונה', how: 'זריקה ראשונה', icon: 'needle', test: (s) => s.injections >= 1 },
  { id: 'inj4', name: 'חודש על המחט', how: '4 זריקות', icon: 'needle', test: (s) => s.injections >= 4 },
  { id: 'inj10', name: 'עשר, ועוד רוקדת', how: '10 זריקות', icon: 'needle', test: (s) => s.injections >= 10 },
  { id: 'inj25', name: 'מלכת המחטים', how: '25 זריקות', icon: 'needle', test: (s) => s.injections >= 25 },
  { id: 'injStreak4', name: 'שעון שוויצרי', how: '4 זריקות בזמן ברצף', icon: 'needle', test: (s) => s.injectStreakBest >= 4 },
  { id: 'sides', name: 'ימינה, שמאלה, סיבוב', how: 'זריקה בכל צד', icon: 'needle', test: (s) => s.bothSides },
  { id: 'water1', name: 'לחיים!', how: 'שתייה ראשונה שנרשמה', icon: 'drop', test: (s) => s.drinks >= 1 },
  { id: 'water7', name: 'שבוע רטוב', how: '7 ימי עמידה ביעד המים', icon: 'drop', test: (s) => s.waterDays >= 7 },
  { id: 'water30', name: 'ים של חודש', how: '30 ימי עמידה ביעד המים', icon: 'drop', test: (s) => s.waterDays >= 30 },
  { id: 'water100', name: 'מאה ימים, אפס מדבר', how: '100 ימי עמידה ביעד המים', icon: 'drop', test: (s) => s.waterDays >= 100 },
  { id: 'waterStreak7', name: 'לא מתייבשת', how: '7 ימי מים ברצף', icon: 'drop', test: (s) => s.waterStreakBest >= 7 },
  { id: 'weigh1', name: 'עליתי, ראיתי, שרדתי', how: 'שקילה ראשונה', icon: 'scale', test: (s) => s.weighIns >= 1 },
  { id: 'weighStreak7', name: 'שבוע של בקרים אמיצים', how: '7 שקילות ברצף', icon: 'scale', test: (s) => s.weighStreakBest >= 7 },
  { id: 'weighStreak30', name: 'חודש בלי להתחמק', how: '30 שקילות ברצף', icon: 'scale', test: (s) => s.weighStreakBest >= 30 },
  { id: 'kg5', name: 'חמישה בחוץ, המסיבה בפנים', how: 'ירידה של 5 ק"ג', icon: 'star', test: (s) => s.kgLost >= 5 },
  { id: 'kg10', name: 'עשירייה נוצצת', how: 'ירידה של 10 ק"ג', icon: 'star', test: (s) => s.kgLost >= 10 },
  { id: 'goal', name: 'הגעתי ליעד, תביאו דיג\'יי', how: 'הגעה למשקל היעד', icon: 'flag', test: (s) => s.goalReached },
  { id: 'pen1', name: 'עט ראשון לפח', how: 'עט ראשון שהסתיים', icon: 'pen', test: (s) => s.pensFinished >= 1 },
  { id: 'backup1', name: 'יש לי גב', how: 'גיבוי ראשון', icon: 'shield', test: (s) => s.hasBackup },
  { id: 'food1', name: 'כתבתי, אז זה קרה', how: 'פריט ראשון ביומן', icon: 'fork', test: (s) => s.foodEntries >= 1 },
  { id: 'fullDay', name: 'שלוש מתוך שלוש', how: 'בוקר, צהריים וערב באותו יום', icon: 'fork', test: (s) => s.fullMealDay },
  { id: 'meals7', name: 'שבוע של יומן', how: '7 ימי רישום ברצף', icon: 'fork', test: (s) => s.mealsStreakBest >= 7 },
  { id: 'meals30', name: 'חודש של יומן, מי היה מאמין', how: '30 ימי רישום ברצף', icon: 'fork', test: (s) => s.mealsStreakBest >= 30 },
  { id: 'scan1', name: 'ביפ!', how: 'סריקת ברקוד ראשונה', icon: 'scan', test: (s) => s.barcodeScans >= 1 },
  { id: 'fav1', name: 'יש לי קבועים', how: 'מועדף ראשון', icon: 'heart', test: (s) => s.favorites >= 1 },
  { id: 'feel1', name: 'מדברת על זה', how: 'רישום הרגשה ראשון', icon: 'heart', test: (s) => s.feelings >= 1 },
  { id: 'feel10', name: 'יומן מצב רוח', how: '10 רישומי הרגשה', icon: 'heart', test: (s) => s.feelings >= 10 },
  { id: 'share1', name: 'משוויצה ובצדק', how: 'שיתוף סיכום ראשון', icon: 'share', test: (s) => s.shares >= 1 },
  { id: 'days30', name: 'חודש במסיבה', how: '30 ימים עם האפליקציה', icon: 'disco', test: (s) => s.daysIn >= 30 },
  { id: 'days100', name: 'מאה ימים של דיסקו', how: '100 ימים עם האפליקציה', icon: 'disco', test: (s) => s.daysIn >= 100 },
];

const KILO_SPECIAL = new Set([5, 10]);
const kiloBadge = (n: number): Badge => ({
  id: `kilo${n}`,
  name: n === 1 ? 'הקילו הראשון עזב את המסיבה' : `קילו מספר ${n} עזב את המסיבה`,
  how: n === 1 ? 'ירידה של ק"ג אחד' : `ירידה של ${n} ק"ג`,
  icon: 'star',
});

export function badgeStats(data: AppData, today: DayKey, rest: Set<DayKey>): BadgeStats {
  const st = allStreaks(data, today, rest);
  const s = data.settings;
  const start = s.startKg ?? data.weights[0]?.kg ?? null;
  const min = data.weights.length ? Math.min(...data.weights.map((w) => w.kg)) : null;
  const kgLost = start != null && min != null ? Math.max(0, Math.round((start - min) * 10) / 10) : 0;
  const mealsByDay = new Map<DayKey, Set<string>>();
  for (const f of data.foods) {
    if (!mealsByDay.has(f.date)) mealsByDay.set(f.date, new Set());
    mealsByDay.get(f.date)!.add(f.meal);
  }
  return {
    injections: data.injections.length,
    injectStreakBest: st.inject.best,
    bothSides: data.injections.some((i) => i.side === 'left') && data.injections.some((i) => i.side === 'right'),
    drinks: data.drinks.length,
    waterDays: doneDays(data, 'water').size,
    waterStreakBest: st.water.best,
    weighIns: data.weights.length,
    weighStreakBest: st.weigh.best,
    kgLost,
    goalReached: s.goalKg != null && min != null && min <= s.goalKg + 1e-9,
    pensFinished: data.meta.pensFinished,
    hasBackup: data.meta.lastBackupAt != null,
    foodEntries: data.foods.length,
    mealsStreakBest: st.meals.best,
    fullMealDay: [...mealsByDay.values()].some((m) => m.has('breakfast') && m.has('lunch') && m.has('dinner')),
    barcodeScans: data.meta.barcodeScans,
    favorites: Object.values(data.foodMemory).filter((m) => m.fav).length,
    feelings: data.feelings.length,
    shares: data.meta.summaryShares,
    daysIn: diffDays(dayKey(new Date(data.meta.installedAt)), today),
  };
}

/** מזהי כל התגים שהתנאי שלהם מתקיים כרגע (כולל תג לכל קילו עגול) */
export function earnedIds(s: BadgeStats): string[] {
  const out = DEFS.filter((d) => d.test(s)).map((d) => d.id);
  for (let n = 1; n <= Math.floor(s.kgLost + 1e-9); n++) if (!KILO_SPECIAL.has(n)) out.push(`kilo${n}`);
  return out;
}

export function badgeById(id: string): Badge | null {
  const d = DEFS.find((x) => x.id === id);
  if (d) return { id: d.id, name: d.name, how: d.how, icon: d.icon };
  const m = /^kilo(\d+)$/.exec(id);
  return m ? kiloBadge(Number(m[1])) : null;
}

/** כל התגים להצגה ברשת: הקבועים, הקילוגרמים שכבר התקבלו, והקילו הבא (נעול) */
export function badgeGrid(earned: Record<string, number>): (Badge & { at: number | null })[] {
  const list: Badge[] = DEFS.map(({ id, name, how, icon }) => ({ id, name, how, icon }));
  let maxKilo = 0;
  for (const id of Object.keys(earned)) {
    const m = /^kilo(\d+)$/.exec(id);
    if (m) maxKilo = Math.max(maxKilo, Number(m[1]));
  }
  if (earned.kg5) maxKilo = Math.max(maxKilo, 5);
  if (earned.kg10) maxKilo = Math.max(maxKilo, 10);
  const kilos: Badge[] = [];
  for (let n = 1; n <= maxKilo + 1; n++) if (!KILO_SPECIAL.has(n)) kilos.push(kiloBadge(n));
  const at = list.findIndex((b) => b.id === 'kg5');
  list.splice(at, 0, ...kilos);
  return list.map((b) => ({ ...b, at: earned[b.id] ?? null }));
}

export const STATIC_BADGE_COUNT = DEFS.length;
