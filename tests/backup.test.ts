import { describe, expect, it } from 'vitest';
import { backupFileName, buildBackup, parseBackup } from '../src/lib/backup';
import { DEFAULT_SETTINGS, defaultMeta } from '../src/lib/types';

const data = {
  settings: { ...DEFAULT_SETTINGS, onboarded: true, startKg: 82, goalKg: 70, injWeekday: 3 },
  meta: { ...defaultMeta(1000), seedLastInjection: '2026-11-23' },
  injections: [{ id: 5, at: 1795000000000, doseMg: 5, side: 'right' as const, site: 'thigh' as const }],
  weights: [{ date: '2026-11-30', kg: 78.4 }],
  drinks: [{ id: 1, at: 1795000100000, ml: 700, kind: 'bottle' as const }],
  foods: [
    { id: 1, date: '2026-11-30', meal: 'lunch' as const, at: 1795000200000, name: 'שוקו', grams: 250, kcal: 140, protein: 8, amount: 1, unit: 'כוס', key: 'db:שוקו' },
  ],
  feelings: [{ id: 1, at: 1795000300000, tags: ['בחילה', 'עייפות'], level: 2 as const, note: 'אחרי הצהריים' }],
  customFoods: [{ id: 'abc', name: 'חטיף', barcode: '7290000000001', kcal100: 400, protein100: 20, servingGrams: 40 }],
  foodMemory: {
    'db:שוקו': {
      amount: 1,
      unit: 'כוס',
      count: 3,
      last: 1795000200000,
      fav: true,
      food: { key: 'db:שוקו', name: 'שוקו', kcal100: 56, protein100: 3.2, units: [{ l: 'כוס', g: 250 }], source: 'db' as const, drink: true },
    },
  },
};

describe('גיבוי ושחזור', () => {
  it('שם הקובץ', () => {
    expect(backupFileName(new Date('2026-11-30T12:00'))).toBe('mesiba-backup-2026-11-30.json');
  });

  it('גיבוי ואז שחזור מחזיר את אותם נתונים', () => {
    const back = parseBackup(buildBackup(data, new Date('2026-11-30T12:00')));
    expect(back.settings).toEqual(data.settings);
    expect(back.weights).toEqual(data.weights);
    expect(back.injections).toEqual([{ at: 1795000000000, doseMg: 5, side: 'right', site: 'thigh' }]);
    expect(back.meta.seedLastInjection).toBe('2026-11-23');
    expect(JSON.parse(buildBackup(data, new Date())).schema).toBe(2);
  });

  it('הנתונים החדשים של 1.1.0 נשמרים ומשוחזרים', () => {
    const meta = { ...data.meta, badges: { inj1: 5 }, pensFinished: 2, quotePlan: { '2026-11-30': { id: 'general:1', text: 'היי' } } };
    const back = parseBackup(buildBackup({ ...data, meta }, new Date('2026-11-30T12:00')));
    expect(back.drinks).toEqual([{ at: 1795000100000, ml: 700, kind: 'bottle' }]);
    expect(back.foods[0]).toMatchObject({ date: '2026-11-30', meal: 'lunch', name: 'שוקו', grams: 250, kcal: 140, key: 'db:שוקו' });
    expect(back.feelings).toEqual([{ at: 1795000300000, tags: ['בחילה', 'עייפות'], level: 2, note: 'אחרי הצהריים' }]);
    expect(back.customFoods).toEqual(data.customFoods);
    expect(back.foodMemory).toEqual(data.foodMemory);
    expect(back.meta.badges).toEqual({ inj1: 5 });
    expect(back.meta.pensFinished).toBe(2);
    expect(back.meta.quotePlan['2026-11-30'].text).toBe('היי');
  });

  it('קובץ גיבוי ישן מגרסה 1.0.x (סכימה 1) ממשיך להיטען', () => {
    const old = JSON.stringify({
      app: 'mesiba',
      schema: 1,
      exportedAt: '2026-11-30T10:00:00.000Z',
      settings: { onboarded: true, injWeekday: 3, injTime: '09:00', doseMg: 5, site: 'thigh', rotation: true, startSide: 'left', startKg: 82, goalKg: null, weighDays: [0, 1, 2] },
      meta: { installedAt: 1000, lastBackupAt: 2000, seedLastInjection: '2026-11-23', rxAlertSent: false },
      injections: [{ id: 5, at: 1795000000000, doseMg: 5, side: 'right', site: 'thigh' }],
      weights: [{ date: '2026-11-30', kg: 78.4 }],
    });
    const back = parseBackup(old);
    expect(back.injections).toHaveLength(1);
    expect(back.weights).toEqual([{ date: '2026-11-30', kg: 78.4 }]);
    expect(back.settings.injWeekday).toBe(3);
    expect(back.settings.weighDays).toEqual([0, 1, 2]);
    expect(back.meta.lastBackupAt).toBe(2000);
    // החדשים מתחילים ריקים, עם ברירות המחדל
    expect(back.drinks).toEqual([]);
    expect(back.foods).toEqual([]);
    expect(back.feelings).toEqual([]);
    expect(back.foodMemory).toEqual({});
    expect(back.settings.waterGoalMl).toBe(2000);
    expect(back.settings.mealLunch).toBe('13:30');
    expect(back.meta.badges).toEqual({});
  });

  it('דוחה קובץ בסכימה 2 עם נתונים חדשים פגומים', () => {
    const f = JSON.parse(buildBackup(data, new Date()));
    expect(() => parseBackup(JSON.stringify({ ...f, drinks: [{ at: 1, ml: 'הרבה' }] }))).toThrow(/פגום/);
    expect(() => parseBackup(JSON.stringify({ ...f, foods: undefined }))).toThrow(/פגום/);
    const fixed = parseBackup(JSON.stringify({ ...f, settings: { ...f.settings, waterRemFrom: '25:99', waterGoalMl: 5 } }));
    expect(fixed.settings.waterRemFrom).toBe('08:00');
    expect(fixed.settings.waterGoalMl).toBe(2000);
  });

  it('דוחה קבצים לא תקינים', () => {
    expect(() => parseBackup('not json')).toThrow();
    expect(() => parseBackup('{"app":"other","schema":1}')).toThrow();
    expect(() => parseBackup(JSON.stringify({ app: 'mesiba', schema: 99, settings: {}, injections: [], weights: [] }))).toThrow(/חדשה יותר/);
    expect(() =>
      parseBackup(JSON.stringify({ app: 'mesiba', schema: 1, settings: {}, injections: [{ at: 'x' }], weights: [] })),
    ).toThrow();
  });

  it('הגדרות לא מוכרות או מסוג שגוי נופלות לברירת המחדל', () => {
    const back = parseBackup(
      JSON.stringify({
        app: 'mesiba',
        schema: 1,
        settings: { doseMg: 'lots', injWeekday: 9, repeatHours: 2, junk: true },
        injections: [],
        weights: [],
      }),
    );
    expect(back.settings.doseMg).toBe(2.5);
    expect(back.settings.injWeekday).toBe(1);
    expect(back.settings.repeatHours).toBe(2);
    expect('junk' in back.settings).toBe(false);
    expect(back.settings.onboarded).toBe(true);
  });
});
