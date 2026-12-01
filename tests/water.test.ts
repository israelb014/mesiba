import { describe, expect, it } from 'vitest';
import { drinkByRules, drinksMl, isDrink } from '../src/lib/fluids';
import { expectedMl, isQuiet, nextSlot, reminderSlots, waterOfDay, waterReminderDue } from '../src/lib/water';

const at = (s: string) => new Date(s);
const base = { on: true, goalMl: 2000, from: '08:00', to: '20:00', lastDrinkAt: null as number | null, blocked: false };

describe('קצב שתייה', () => {
  it('הכמות הצפויה עולה באופן אחיד בין 08:00 ל-20:00', () => {
    expect(expectedMl(2000, '08:00', '20:00', at('2026-12-06T08:00'))).toBe(0);
    expect(expectedMl(2000, '08:00', '20:00', at('2026-12-06T14:00'))).toBe(1000);
    expect(expectedMl(2000, '08:00', '20:00', at('2026-12-06T20:00'))).toBe(2000);
    expect(expectedMl(2000, '08:00', '20:00', at('2026-12-06T23:00'))).toBe(2000);
    expect(expectedMl(2000, '08:00', '20:00', at('2026-12-06T06:00'))).toBe(0);
  });

  it('משבצות כל שעתיים מ-08:00 עד 20:00', () => {
    const slots = reminderSlots('2026-12-06', '08:00', '20:00', 120).map((d) => d.getHours());
    expect(slots).toEqual([8, 10, 12, 14, 16, 18, 20]);
    expect(nextSlot(at('2026-12-06T10:00:01'), '08:00', '20:00', 120).getHours()).toBe(12);
    expect(nextSlot(at('2026-12-06T20:30'), '08:00', '20:00', 120).toISOString()).toBe(at('2026-12-07T08:00').toISOString());
  });
});

describe('תזכורת שתייה', () => {
  it('נשלחת כשהיא מאחורי הקצב', () => {
    expect(waterReminderDue({ ...base, slot: at('2026-12-06T12:00'), totalMl: 200 })).toBe(true);
  });
  it('לא נשלחת כשהיא בקצב או לפניו', () => {
    expect(waterReminderDue({ ...base, slot: at('2026-12-06T12:00'), totalMl: 700 })).toBe(false);
    expect(waterReminderDue({ ...base, slot: at('2026-12-06T10:00'), totalMl: 400 })).toBe(false);
  });
  it('לא נשלחת במשבצת הראשונה (עוד אין קצב לפגר אחריו)', () => {
    expect(waterReminderDue({ ...base, slot: at('2026-12-06T08:00'), totalMl: 0 })).toBe(false);
  });
  it('לא נשלחת אם שתתה בחצי השעה האחרונה', () => {
    const slot = at('2026-12-06T12:00');
    expect(waterReminderDue({ ...base, slot, totalMl: 200, lastDrinkAt: slot.getTime() - 20 * 60000 })).toBe(false);
    expect(waterReminderDue({ ...base, slot, totalMl: 200, lastDrinkAt: slot.getTime() - 31 * 60000 })).toBe(true);
  });
  it('לא נשלחת כשכבויה, בשבת/חג, מחוץ לשעות או בשעות השקט', () => {
    const slot = at('2026-12-06T12:00');
    expect(waterReminderDue({ ...base, slot, totalMl: 0, on: false })).toBe(false);
    expect(waterReminderDue({ ...base, slot, totalMl: 0, blocked: true })).toBe(false);
    expect(waterReminderDue({ ...base, slot: at('2026-12-06T21:00'), totalMl: 0 })).toBe(false);
    expect(waterReminderDue({ ...base, to: '23:30', slot: at('2026-12-06T23:00'), totalMl: 0 })).toBe(false);
    expect(waterReminderDue({ ...base, from: '06:00', slot: at('2026-12-06T06:30'), totalMl: 0 })).toBe(false);
  });
  it('שעות שקט: 22:00 עד 07:00', () => {
    expect(isQuiet(at('2026-12-06T22:00'))).toBe(false);
    expect(isQuiet(at('2026-12-06T22:01'))).toBe(true);
    expect(isQuiet(at('2026-12-06T03:00'))).toBe(true);
    expect(isQuiet(at('2026-12-06T07:00'))).toBe(false);
  });
});

describe('סוגי משקאות (כמו ב-70)', () => {
  it('מזהה משקאות לפי שם ויחידה', () => {
    expect(drinkByRules('קפה הפוך', 'כוס')).toBe(true);
    expect(drinkByRules('מים', 'גרם')).toBe(true);
    expect(drinkByRules('משהו', 'פחית')).toBe(true);
    expect(drinkByRules('שוקולד חלב', 'גרם')).toBe(false);
    expect(drinkByRules('אננס', 'כוס')).toBe(false);
    expect(drinkByRules('אבקת חלבון', 'כף')).toBe(false);
    expect(drinkByRules('לחם לבן', 'פרוסה')).toBe(false);
    expect(drinkByRules('לבן', 'כוס')).toBe(true);
    expect(drinkByRules('בירה', 'פחית')).toBe(false); // אלכוהול לא נספר
  });
  it('בחירה ידנית גוברת על הכללים', () => {
    expect(isDrink({ name: 'מרק עוף', unit: 'קערה', fluid: true })).toBe(true);
    expect(isDrink({ name: 'קפה', unit: 'כוס', fluid: false })).toBe(false);
  });
  it('משקאות מיומן האוכל נספרים ליעד המים', () => {
    const foods = [
      { id: 1, date: '2026-12-06', meal: 'breakfast' as const, at: 1, name: 'קפה הפוך', grams: 240, kcal: 90, protein: 5, amount: 1, unit: 'כוס' },
      { id: 2, date: '2026-12-06', meal: 'lunch' as const, at: 2, name: 'אורז', grams: 150, kcal: 190, protein: 4, amount: 150, unit: 'גרם' },
    ];
    expect(drinksMl(foods)).toBe(240);
    const drinks = [
      { at: at('2026-12-06T09:00').getTime(), ml: 700, kind: 'bottle' as const },
      { at: at('2026-12-05T09:00').getTime(), ml: 200, kind: 'cup' as const },
    ];
    expect(waterOfDay({ drinks, foods }, '2026-12-06')).toBe(940);
    expect(waterOfDay({ drinks, foods }, '2026-12-05')).toBe(200);
  });
});
