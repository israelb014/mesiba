import { describe, expect, it } from 'vitest';
import { badgeGrid, badgeStats, earnedIds, STATIC_BADGE_COUNT } from '../src/lib/badges';
import type { AppData } from '../src/lib/db';
import { restDays } from '../src/lib/shabbat';
import { allStreaks, dayStreak, injectStreak } from '../src/lib/streaks';
import { DEFAULT_SETTINGS, defaultMeta, type Injection } from '../src/lib/types';

const noSkip = () => false;
const set = (...d: string[]) => new Set(d);
const inj = (day: string, side: 'left' | 'right' = 'left'): Injection => ({ at: new Date(`${day}T09:00`).getTime(), doseMg: 2.5, side, site: 'belly' });

function make(over: Partial<AppData> = {}): AppData {
  return {
    settings: { ...DEFAULT_SETTINGS, onboarded: true, startKg: 90 },
    meta: defaultMeta(new Date('2026-11-01T10:00').getTime()),
    injections: [],
    weights: [],
    drinks: [],
    foods: [],
    feelings: [],
    customFoods: [],
    foodMemory: {},
    band: [],
    bandMeta: { lastPolarSync: null },
    ...over,
  };
}

describe('רצפים', () => {
  it('סופר ימים רצופים, והיום לא שובר רצף כל עוד לא נגמר', () => {
    expect(dayStreak(set('2026-12-01', '2026-12-02', '2026-12-03'), '2026-12-03', noSkip)).toEqual({ current: 3, best: 3, doneToday: true });
    expect(dayStreak(set('2026-12-01', '2026-12-02'), '2026-12-03', noSkip)).toEqual({ current: 2, best: 2, doneToday: false });
  });
  it('יום שהוחמץ שובר רצף, והשיא נשמר', () => {
    const s = dayStreak(set('2026-12-01', '2026-12-02', '2026-12-03', '2026-12-05'), '2026-12-05', noSkip);
    expect(s).toEqual({ current: 1, best: 3, doneToday: true });
    expect(dayStreak(set('2026-12-01'), '2026-12-04', noSkip).current).toBe(0);
  });
  it('שבת לא שוברת רצף', () => {
    // 2026-12-12 היא שבת
    const rest = restDays(new Date('2026-12-01T00:00'), new Date('2026-12-20T00:00'));
    expect(rest.has('2026-12-12')).toBe(true);
    const done = set('2026-12-09', '2026-12-10', '2026-12-11', '2026-12-13');
    expect(dayStreak(done, '2026-12-13', (k) => rest.has(k)).current).toBe(4);
    expect(dayStreak(done, '2026-12-13', noSkip).current).toBe(1);
  });
  it('חג לא שובר רצף (פסח 2027)', () => {
    const rest = restDays(new Date('2027-04-15T00:00'), new Date('2027-04-30T00:00'));
    expect(rest.has('2027-04-22')).toBe(true); // יום טוב ראשון של פסח
    expect(rest.has('2027-04-21')).toBe(false); // ערב חג
    const done = set('2027-04-20', '2027-04-21', '2027-04-23');
    expect(dayStreak(done, '2027-04-23', (k) => rest.has(k)).current).toBe(3);
  });
  it('אם בכל זאת נעשה בשבת — זה נספר', () => {
    const rest = set('2026-12-12');
    expect(dayStreak(set('2026-12-11', '2026-12-12', '2026-12-13'), '2026-12-13', (k) => rest.has(k)).current).toBe(3);
  });
  it('זריקות בזמן: 5 עד 9 ימים בין זריקה לזריקה', () => {
    const list = [inj('2026-11-01'), inj('2026-11-08'), inj('2026-11-15'), inj('2026-11-22')];
    expect(injectStreak(list, 0, '2026-11-24')).toMatchObject({ current: 4, best: 4 });
    // דילוג של שבועיים מאפס
    expect(injectStreak([...list, inj('2026-12-06')], 0, '2026-12-06')).toMatchObject({ current: 1, best: 4 });
    // הקדמה לפני שבת/חג (6 ימים) לא שוברת
    expect(injectStreak([inj('2026-11-07'), inj('2026-11-13')], 6, '2026-11-13').current).toBe(2);
    // עבר יותר מיום מאז שהגיע הזמן
    expect(injectStreak(list, 0, '2026-12-02').current).toBe(0);
  });
  it('ארבעת הרצפים יחד: שקילה מדלגת גם על ימים שלא בימי השקילה', () => {
    const data = make({
      settings: { ...DEFAULT_SETTINGS, onboarded: true, weighDays: [0, 1, 2, 3, 4] },
      weights: ['2026-12-08', '2026-12-09', '2026-12-10', '2026-12-13'].map((date) => ({ date, kg: 80 })),
      drinks: ['2026-12-10', '2026-12-11', '2026-12-13'].map((d) => ({ at: new Date(`${d}T10:00`).getTime(), ml: 2000, kind: 'free' as const })),
      foods: [{ date: '2026-12-13', meal: 'lunch', at: 1, name: 'סלט', grams: 100, kcal: 50, protein: 2, amount: 100, unit: 'גרם' }],
    });
    const st = allStreaks(data, '2026-12-13', set('2026-12-12'));
    expect(st.weigh.current).toBe(4); // שישי ושבת לא נדרשים
    expect(st.water.current).toBe(3);
    expect(st.meals.current).toBe(1);
    expect(st.inject.current).toBe(0);
  });
});

describe('תגים', () => {
  it('יש לפחות 25 תגים קבועים', () => {
    expect(STATIC_BADGE_COUNT).toBeGreaterThanOrEqual(25);
  });
  it('בלי נתונים אין תגים', () => {
    expect(earnedIds(badgeStats(make(), '2026-11-02', new Set()))).toEqual([]);
  });
  it('זריקות, שתייה, שקילה, קילוגרמים עגולים, עט וגיבוי', () => {
    const data = make({
      injections: [inj('2026-11-01', 'left'), inj('2026-11-08', 'right'), inj('2026-11-15'), inj('2026-11-22', 'right')],
      weights: [
        { date: '2026-11-01', kg: 90 },
        { date: '2026-11-20', kg: 86.4 },
      ],
      drinks: [{ at: new Date('2026-11-20T10:00').getTime(), ml: 700, kind: 'bottle' }],
      meta: { ...defaultMeta(new Date('2026-11-01T10:00').getTime()), pensFinished: 1, lastBackupAt: 5 },
    });
    const ids = earnedIds(badgeStats(data, '2026-11-24', new Set()));
    for (const id of ['inj1', 'inj4', 'injStreak4', 'sides', 'water1', 'weigh1', 'pen1', 'backup1', 'kilo1', 'kilo2', 'kilo3']) expect(ids).toContain(id);
    for (const id of ['inj10', 'kilo4', 'kg5', 'water7', 'goal', 'days30']) expect(ids).not.toContain(id);
  });
  it('5 ו-10 ק"ג הם תגים מיוחדים, ושאר הקילוגרמים מקבלים תג משלהם', () => {
    const data = make({ weights: [{ date: '2026-11-20', kg: 79.5 }] });
    const ids = earnedIds(badgeStats(data, '2026-11-24', new Set()));
    expect(ids).toContain('kg5');
    expect(ids).toContain('kg10');
    expect(ids).toContain('kilo9');
    expect(ids).not.toContain('kilo5');
    expect(ids).not.toContain('kilo10');
    expect(ids).not.toContain('kilo11');
  });
  it('7 ימי עמידה ביעד המים, ורצף מים שמדלג על שבת', () => {
    const days = ['2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-13'];
    const data = make({ drinks: days.map((d) => ({ at: new Date(`${d}T10:00`).getTime(), ml: 2100, kind: 'free' as const })) });
    const ids = earnedIds(badgeStats(data, '2026-12-13', set('2026-12-12')));
    expect(ids).toContain('water7');
    expect(ids).toContain('waterStreak7');
  });
  it('רשת התגים: הכול מוצג, נעולים בלי תאריך, והקילו הבא מופיע נעול', () => {
    const grid = badgeGrid({ inj1: 100, kilo1: 200, kilo2: 300 });
    expect(grid.length).toBeGreaterThanOrEqual(STATIC_BADGE_COUNT + 3);
    expect(grid.find((b) => b.id === 'inj1')!.at).toBe(100);
    expect(grid.find((b) => b.id === 'inj25')!.at).toBeNull();
    expect(grid.find((b) => b.id === 'kilo3')!.at).toBeNull();
    expect(grid.find((b) => b.id === 'kilo4')).toBeUndefined();
    expect(new Set(grid.map((b) => b.name)).size).toBe(grid.length);
  });
});
