import { describe, expect, it } from 'vitest';
import { dayKey, timeOf } from '../src/lib/dates';
import { adjustInjectionReminder, planNotifications, repeatTimes } from '../src/lib/schedule';
import { blockedWindows, windowAt } from '../src/lib/shabbat';
import { DEFAULT_SETTINGS, type Settings } from '../src/lib/types';

const D = (s: string) => new Date(s);
const win = (from: string, to: string) => blockedWindows(D(from), D(to));
const stamp = (d: Date) => `${dayKey(d)} ${timeOf(d)}`;

describe('חלונות שבת וחג (רמלה, לוח ישראל)', () => {
  it('שבת רגילה: מהדלקת נרות בשישי עד צאת שבת', () => {
    const ws = win('2026-12-01T00:00', '2026-12-08T00:00');
    const w = windowAt(ws, D('2026-12-05T12:00'))!;
    expect(dayKey(w.start)).toBe('2026-12-04');
    expect(dayKey(w.end)).toBe('2026-12-05');
    expect(w.start.getHours()).toBe(16);
    expect(w.end.getHours()).toBe(17);
    expect(windowAt(ws, D('2026-12-04T12:00'))).toBeNull();
    expect(windowAt(ws, D('2026-12-05T20:00'))).toBeNull();
  });

  it('ראש השנה צמוד לשבת — חלון אחד רצוף', () => {
    const ws = win('2027-09-28T00:00', '2027-10-06T00:00');
    const w = windowAt(ws, D('2027-10-02T12:00'))!;
    expect(dayKey(w.start)).toBe('2027-10-01');
    expect(dayKey(w.end)).toBe('2027-10-03');
  });

  it('יום טוב אחד בישראל: שביעי של פסח נגמר באותו ערב', () => {
    // פסח תשפ"ז: 22.04.2027 (חמישי). יום שני של גלויות (23.04 בבוקר) אינו חג בישראל
    const ws = win('2027-04-19T00:00', '2027-04-25T00:00');
    expect(windowAt(ws, D('2027-04-22T12:00'))).not.toBeNull();
    expect(windowAt(ws, D('2027-04-23T10:00'))).toBeNull();
  });
});

describe('הקדמת תזכורת זריקה בשבת/חג', () => {
  const ws = win('2026-11-25T00:00', '2027-10-10T00:00');

  it('יום חול — בלי שינוי', () => {
    expect(stamp(adjustInjectionReminder(D('2026-11-30T09:00'), ws))).toBe('2026-11-30 09:00');
  });

  it('שבת — מוקדם לשישי באותה שעה', () => {
    expect(stamp(adjustInjectionReminder(D('2026-12-05T09:00'), ws))).toBe('2026-12-04 09:00');
  });

  it('שבת בשעה מאוחרת — לא אחרי שעתיים לפני הדלקת נרות', () => {
    const w = windowAt(ws, D('2026-12-05T12:00'))!;
    const got = adjustInjectionReminder(D('2026-12-05T16:00'), ws);
    expect(got.getTime()).toBe(w.start.getTime() - 2 * 3600000);
    expect(dayKey(got)).toBe('2026-12-04');
  });

  it('שישי אחרי הדלקת נרות — שעתיים לפני הדלקת נרות', () => {
    const w = windowAt(ws, D('2026-12-05T12:00'))!;
    const got = adjustInjectionReminder(D('2026-12-04T20:00'), ws);
    expect(got.getTime()).toBe(w.start.getTime() - 2 * 3600000);
  });

  it('שישי לפני הדלקת נרות — בלי שינוי', () => {
    expect(stamp(adjustInjectionReminder(D('2026-12-04T15:00'), ws))).toBe('2026-12-04 15:00');
  });

  it('ראש השנה ביום ראשון אחרי שבת — מוקדם לשישי', () => {
    expect(stamp(adjustInjectionReminder(D('2027-10-03T09:00'), ws))).toBe('2027-10-01 09:00');
  });

  it('יום טוב ביום חול — מוקדם לערב החג', () => {
    // פסח 22.04.2027 יום חמישי
    expect(stamp(adjustInjectionReminder(D('2027-04-22T09:00'), ws))).toBe('2027-04-21 09:00');
  });

  it('שבועות בשישי ואחריו שבת — מוקדם לחמישי', () => {
    expect(stamp(adjustInjectionReminder(D('2027-06-11T09:00'), ws))).toBe('2027-06-10 09:00');
    expect(stamp(adjustInjectionReminder(D('2027-06-12T09:00'), ws))).toBe('2027-06-10 09:00');
  });
});

describe('תזכורות חוזרות', () => {
  const ws = win('2026-11-25T00:00', '2026-12-20T00:00');

  it('כל 3 שעות עד 22:00, ולמחרת מ-09:00', () => {
    const got = repeatTimes(D('2026-11-30T09:00'), 3, ws, D('2026-12-01T23:59')).map(stamp);
    expect(got).toEqual([
      '2026-11-30 12:00',
      '2026-11-30 15:00',
      '2026-11-30 18:00',
      '2026-11-30 21:00',
      '2026-12-01 09:00',
      '2026-12-01 12:00',
      '2026-12-01 15:00',
      '2026-12-01 18:00',
      '2026-12-01 21:00',
    ]);
  });

  it('כל שעה — האחרונה ב-22:00', () => {
    const got = repeatTimes(D('2026-11-30T19:30'), 1, ws, D('2026-11-30T23:59')).map(stamp);
    expect(got).toEqual(['2026-11-30 20:30', '2026-11-30 21:30']);
    const all = repeatTimes(D('2026-11-30T09:00'), 1, ws, D('2026-11-30T23:59')).map(stamp);
    expect(all.at(-1)).toBe('2026-11-30 22:00');
  });

  it('בשבת מדולגות ומתחדשות שעה אחרי צאת השבת', () => {
    const w = windowAt(ws, D('2026-12-05T12:00'))!;
    const got = repeatTimes(D('2026-12-03T09:00'), 3, ws, D('2026-12-06T12:30'));
    expect(got.some((t) => windowAt(ws, t))).toBe(false);
    const fri = got.filter((t) => dayKey(t) === '2026-12-04').map(stamp);
    expect(fri).toEqual(['2026-12-04 09:00', '2026-12-04 12:00', '2026-12-04 15:00']);
    const sat = got.filter((t) => dayKey(t) === '2026-12-05');
    expect(sat[0].getTime()).toBe(w.end.getTime() + 3600000);
    expect(sat[1].getTime()).toBe(w.end.getTime() + 4 * 3600000);
    expect(sat.length).toBe(2);
    expect(got.filter((t) => dayKey(t) === '2026-12-06').map(stamp)).toEqual([
      '2026-12-06 09:00',
      '2026-12-06 12:00',
    ]);
  });
});

describe('תכנון התראות', () => {
  const base: Settings = { ...DEFAULT_SETTINGS, onboarded: true };
  const plan = (over: Partial<Settings>, now: string, extra: object = {}) => {
    const n = D(now);
    return planNotifications({
      now: n,
      settings: { ...base, ...over },
      injections: [],
      seedLastInjection: null,
      weighedToday: false,
      lastBackupAt: null,
      installedAt: n.getTime(),
      windows: blockedWindows(n, new Date(n.getTime() + 60 * 86400000)),
      ...extra,
    });
  };

  it('8 שבועות קדימה של תזכורות זריקה, צדדים מתחלפים', () => {
    const p = plan({}, '2026-11-29T12:00').filter((x) => x.kind === 'inject');
    expect(p.length).toBe(8);
    expect(stamp(p[0].at)).toBe('2026-11-30 09:00');
    expect(p[0].title).toBe('היום יום זריקה · צד שמאל');
    expect(p[1].title).toBe('היום יום זריקה · צד ימין');
    expect(stamp(p[7].at)).toBe('2027-01-18 09:00');
  });

  it('אף התראה לא נופלת בשבת או בחג', () => {
    const n = D('2027-09-20T08:00');
    const ws = blockedWindows(n, new Date(n.getTime() + 60 * 86400000));
    const p = plan({ injWeekday: 6, repeatHours: 1, weighDays: [0, 1, 2, 3, 4, 5, 6] }, '2027-09-20T08:00');
    expect(p.length).toBeGreaterThan(50);
    expect(p.filter((x) => windowAt(ws, x.at))).toEqual([]);
  });

  it('יום זריקה בשבת — התזכורת בשישי', () => {
    const p = plan({ injWeekday: 6 }, '2026-11-30T12:00').filter((x) => x.kind === 'inject');
    expect(stamp(p[0].at)).toBe('2026-12-04 09:00');
  });

  it('שקילה: לא נשלחת אם כבר נשקלה היום, ורק בימים שנבחרו', () => {
    const a = plan({}, '2026-11-30T06:00').filter((x) => x.kind === 'weigh');
    expect(stamp(a[0].at)).toBe('2026-11-30 07:00');
    const b = plan({}, '2026-11-30T06:00', { weighedToday: true }).filter((x) => x.kind === 'weigh');
    expect(stamp(b[0].at)).toBe('2026-12-01 07:00');
    expect(a.some((x) => x.at.getDay() === 6)).toBe(false);
    expect(plan({ weighOn: false }, '2026-11-30T06:00').some((x) => x.kind === 'weigh')).toBe(false);
  });

  it('זריקה שלא סומנה — תזכורות חוזרות ממשיכות; כיבוי מבטל', () => {
    const p = plan({}, '2026-12-01T10:00', { seedLastInjection: '2026-11-23' });
    const r = p.filter((x) => x.kind === 'repeat');
    expect(stamp(r[0].at)).toBe('2026-12-01 12:00');
    expect(r[0].title).toBe('עוד לא סימנת זריקה · צד שמאל');
    expect(plan({ repeatOn: false }, '2026-12-01T10:00').some((x) => x.kind === 'repeat')).toBe(false);
  });

  it('גיבוי: X ימים אחרי הגיבוי האחרון', () => {
    const p = plan({}, '2026-11-30T12:00', { lastBackupAt: D('2026-11-20T12:00').getTime() });
    const b = p.filter((x) => x.kind === 'backup');
    expect(stamp(b[0].at)).toBe('2026-12-20 10:00');
    expect(plan({ backupOn: false }, '2026-11-30T12:00').some((x) => x.kind === 'backup')).toBe(false);
  });

  it('מזהים ייחודיים', () => {
    const p = plan({ repeatHours: 1 }, '2026-11-30T12:00');
    expect(new Set(p.map((x) => x.id)).size).toBe(p.length);
    expect(p.length).toBeLessThan(450);
  });
});
