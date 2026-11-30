import { describe, expect, it } from 'vitest';
import { backupFileName, buildBackup, parseBackup } from '../src/lib/backup';
import { DEFAULT_SETTINGS, defaultMeta } from '../src/lib/types';

const data = {
  settings: { ...DEFAULT_SETTINGS, onboarded: true, startKg: 82, goalKg: 70, injWeekday: 3 },
  meta: { ...defaultMeta(1000), seedLastInjection: '2026-11-23' },
  injections: [{ id: 5, at: 1795000000000, doseMg: 5, side: 'right' as const, site: 'thigh' as const }],
  weights: [{ date: '2026-11-30', kg: 78.4 }],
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
    expect(JSON.parse(buildBackup(data, new Date())).schema).toBe(1);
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
