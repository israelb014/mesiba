import { describe, expect, it } from 'vitest';
import {
  consumeDose,
  countdown,
  isNewRecord,
  nextInjectionDate,
  suggestedSide,
} from '../src/lib/logic';
import type { Injection } from '../src/lib/types';

const inj = (iso: string, side: 'left' | 'right'): Injection => ({
  at: new Date(iso).getTime(),
  doseMg: 2.5,
  side,
  site: 'belly',
});

describe('הזריקה הבאה', () => {
  // 2026-11-30 הוא יום שני
  it('בלי זריקה קודמת — יום הזריקה הקרוב, כולל היום', () => {
    expect(nextInjectionDate(null, 1, '2026-11-30')).toBe('2026-11-30');
    expect(nextInjectionDate(null, 1, '2026-12-01')).toBe('2026-12-07');
    expect(nextInjectionDate(null, 6, '2026-11-30')).toBe('2026-12-05');
  });

  it('זריקה ביום הקבוע — שבוע אחרי', () => {
    expect(nextInjectionDate('2026-11-30', 1, '2026-11-30')).toBe('2026-12-07');
    expect(nextInjectionDate('2026-11-30', 1, '2026-12-03')).toBe('2026-12-07');
  });

  it('זריקה באיחור של יומיים — חוזרת ליום הקבוע', () => {
    expect(nextInjectionDate('2026-12-02', 1, '2026-12-02')).toBe('2026-12-07');
  });

  it('זריקה שהוקדמה ביום (ערב שבת) — לא יוצאת למחרת', () => {
    // יום זריקה שבת, הוזרק בשישי 04.12
    expect(nextInjectionDate('2026-12-04', 6, '2026-12-04')).toBe('2026-12-12');
  });

  it('לא סומנה זריקה — היעד נשאר בעבר (איחור)', () => {
    const c = countdown('2026-11-23', 1, '2026-12-02');
    expect(c.next).toBe('2026-11-30');
    expect(c.days).toBe(-2);
    expect(c.progress).toBe(1);
  });

  it('ספירה לאחור והתקדמות', () => {
    const c = countdown('2026-11-30', 1, '2026-12-04');
    expect(c.days).toBe(3);
    expect(c.progress).toBeCloseTo(4 / 7);
    expect(countdown('2026-11-30', 1, '2026-12-07').days).toBe(0);
  });
});

describe('רוטציית צדדים', () => {
  const s = { rotation: true, startSide: 'left' as const };
  it('בלי זריקות — צד ההתחלה', () => {
    expect(suggestedSide([], s)).toBe('left');
    expect(suggestedSide([], { rotation: true, startSide: 'right' })).toBe('right');
  });
  it('ההפך מהזריקה האחרונה שנשמרה', () => {
    expect(suggestedSide([inj('2026-11-23T09:00', 'left')], s)).toBe('right');
    expect(
      suggestedSide([inj('2026-11-30T09:00', 'right'), inj('2026-11-23T09:00', 'left')], s),
    ).toBe('left');
  });
  it('לפי זמן הזריקה ולא לפי סדר השמירה', () => {
    expect(
      suggestedSide([inj('2026-11-30T09:00', 'left'), inj('2026-11-16T09:00', 'right')], s),
    ).toBe('right');
  });
  it('רוטציה כבויה — תמיד צד ההתחלה', () => {
    const off = { rotation: false, startSide: 'left' as const };
    expect(suggestedSide([inj('2026-11-30T09:00', 'left')], off)).toBe('left');
    expect(suggestedSide([inj('2026-11-30T09:00', 'right')], off)).toBe('left');
  });
});

describe('ספירת עטים', () => {
  it('כל זריקה מורידה מנה', () => {
    expect(consumeDose({ dosesPerPen: 4, dosesLeft: 4, pensAtHome: 0 })).toMatchObject({
      dosesLeft: 3,
      pensAtHome: 0,
      lastDoseAlert: false,
    });
  });
  it('ב-0 עם עטים בבית — מוריד עט ומאפס ל-4', () => {
    expect(consumeDose({ dosesPerPen: 4, dosesLeft: 1, pensAtHome: 2 })).toMatchObject({
      dosesLeft: 4,
      pensAtHome: 1,
      lastDoseAlert: false,
    });
  });
  it('נשארה מנה אחת ואין עטים — התראת מרשם', () => {
    expect(consumeDose({ dosesPerPen: 4, dosesLeft: 2, pensAtHome: 0 }).lastDoseAlert).toBe(true);
    expect(consumeDose({ dosesPerPen: 4, dosesLeft: 2, pensAtHome: 1 }).lastDoseAlert).toBe(false);
  });
  it('ב-0 בלי עטים — נשאר 0', () => {
    expect(consumeDose({ dosesPerPen: 4, dosesLeft: 1, pensAtHome: 0 })).toMatchObject({
      dosesLeft: 0,
      pensAtHome: 0,
      lastDoseAlert: false,
    });
    expect(consumeDose({ dosesPerPen: 4, dosesLeft: 0, pensAtHome: 0 }).dosesLeft).toBe(0);
  });
  it('מחזור מלא של עט', () => {
    let p = { dosesPerPen: 4, dosesLeft: 4, pensAtHome: 1 };
    const seen: number[] = [];
    for (let i = 0; i < 7; i++) {
      p = consumeDose(p);
      seen.push(p.dosesLeft);
    }
    expect(seen).toEqual([3, 2, 1, 4, 3, 2, 1]);
    expect(p.pensAtHome).toBe(0);
  });
});

describe('שיא משקל', () => {
  it('נמוך מכל הקודמים וממשקל ההתחלה', () => {
    const ws = [{ date: '2026-11-01', kg: 80 }];
    expect(isNewRecord(ws, 82, { date: '2026-11-02', kg: 79.9 })).toBe(true);
    expect(isNewRecord(ws, 82, { date: '2026-11-02', kg: 80 })).toBe(false);
    expect(isNewRecord([], null, { date: '2026-11-02', kg: 80 })).toBe(false);
  });
});
