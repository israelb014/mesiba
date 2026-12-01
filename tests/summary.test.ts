import { describe, expect, it } from 'vitest';
import type { AppData } from '../src/lib/db';
import { dailySummary, monthOf, summaryFor, weekOf } from '../src/lib/summary';
import { DEFAULT_SETTINGS, defaultMeta } from '../src/lib/types';

const t = (s: string) => new Date(s).getTime();
const data: AppData = {
  settings: { ...DEFAULT_SETTINGS, onboarded: true, startKg: 90 },
  meta: { ...defaultMeta(t('2026-11-01T10:00')), badges: { inj1: t('2026-12-09T09:05'), water1: t('2026-11-20T10:00') } },
  injections: [{ at: t('2026-12-09T09:00'), doseMg: 5, side: 'right', site: 'belly' }],
  weights: [
    { date: '2026-12-05', kg: 88.0 },
    { date: '2026-12-07', kg: 87.6 },
    { date: '2026-12-10', kg: 87.1 },
  ],
  drinks: [
    { at: t('2026-12-10T09:00'), ml: 700, kind: 'bottle' },
    { at: t('2026-12-10T12:00'), ml: 200, kind: 'cup' },
    { at: t('2026-12-08T12:00'), ml: 2000, kind: 'free' },
  ],
  foods: [
    { date: '2026-12-10', meal: 'breakfast', at: t('2026-12-10T08:00'), name: 'קפה הפוך', grams: 250, kcal: 100, protein: 6.5, amount: 1, unit: 'כוס' },
    { date: '2026-12-10', meal: 'lunch', at: t('2026-12-10T13:00'), name: 'חזה עוף', grams: 150, kcal: 248, protein: 46.5, amount: 150, unit: 'גרם' },
  ],
  feelings: [
    { at: t('2026-12-10T10:00'), tags: ['בחילה', 'עייפות'], level: 2 },
    { at: t('2026-12-09T20:00'), tags: ['בחילה'], level: 1 },
  ],
  customFoods: [],
  foodMemory: {},
  band: [],
  bandMeta: { lastPolarSync: null },
};
const line = (s: { lines: { label: string; value: string }[] }, label: string) => s.lines.find((l) => l.label === label)!.value;

describe('סיכומים', () => {
  it('יומי: מים (כולל משקאות מהיומן), ארוחות, קלוריות, חלבון, משקל והרגשה', () => {
    const s = dailySummary(data, '2026-12-10');
    expect(s.title).toBe('סיכום יומי · 10.12.26');
    expect(line(s, 'מים')).toBe('1.1 / 2.0 ליטר'); // 700 + 200 + קפה 250
    expect(line(s, 'ארוחות שנרשמו')).toBe('בוקר · צהריים');
    expect(line(s, 'קלוריות')).toBe('348');
    expect(line(s, 'חלבון')).toBe("53 ג'");
    expect(line(s, 'משקל')).toBe('87.1 ק"ג');
    expect(line(s, 'הרגשה')).toBe('בחילה · עייפות');
  });
  it('יומי בלי נתונים', () => {
    const s = dailySummary(data, '2026-12-01');
    expect(line(s, 'ארוחות שנרשמו')).toBe('לא נרשמו');
    expect(line(s, 'משקל')).toBe('לא נשקלת');
    expect(line(s, 'הרגשה')).toBe('לא דווח');
  });
  it('שבועי: ראשון עד שבת, שינוי משקל מול סוף השבוע הקודם', () => {
    expect(weekOf('2026-12-10')).toEqual({ from: '2026-12-06', to: '2026-12-12' });
    const s = summaryFor(data, 'weekly', 0, '2026-12-12');
    expect(s.title).toBe('סיכום שבועי · 06.12–12.12');
    expect(line(s, 'שינוי משקל')).toBe('ירידה של 0.9 ק"ג'); // 88.0 → 87.1
    expect(line(s, 'ממוצע מים ביום')).toBe('0.5 ליטר'); // 3150 / 7
    expect(line(s, 'ימי עמידה ביעד המים')).toBe('1 מתוך 7');
    expect(line(s, 'זריקה')).toBe('09.12 · צד ימין · 5 מ"ג');
    expect(line(s, 'הרגשות שדווחו')).toBe('בחילה ×2 · עייפות');
    expect(line(s, 'תגים חדשים')).toBe('הדקירה הראשונה');
  });
  it('שבוע בעיצומו מחושב רק עד היום, ודפדוף אחורה עובד', () => {
    expect(line(summaryFor(data, 'weekly', 0, '2026-12-10'), 'ימי עמידה ביעד המים')).toBe('1 מתוך 5');
    const prev = summaryFor(data, 'weekly', 1, '2026-12-10');
    expect(prev.from).toBe('2026-11-29');
    expect(line(prev, 'זריקה')).toBe('לא נרשמה');
    expect(line(prev, 'שינוי משקל')).toBe('בלי שינוי'); // שקילה אחת בלבד
  });
  it('חודשי: כולל שקילות לגרף', () => {
    expect(monthOf('2026-12-10')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    const s = summaryFor(data, 'monthly', 0, '2026-12-31');
    expect(s.title).toBe('סיכום חודשי · דצמבר 2026');
    expect(s.weights).toHaveLength(3);
    expect(line(s, 'שינוי משקל')).toBe('ירידה של 0.9 ק"ג');
    expect(summaryFor(data, 'monthly', 1, '2026-12-31').title).toBe('סיכום חודשי · נובמבר 2026');
    expect(line(summaryFor(data, 'monthly', 1, '2026-12-31'), 'תגים חדשים')).toBe('לחיים!');
  });
});
