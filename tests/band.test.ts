import { describe, expect, it } from 'vitest';
import { applySync, bandAverages, fmtDuration, mergeDays, parseDay, parseDaysResponse, syncQueries } from '../src/lib/band';
import type { AppData } from '../src/lib/db';
import { weekExport } from '../src/lib/export';
import { afterInjection, sleepVsWeight } from '../src/lib/patterns';
import { EMPTY_CTX, categories, pickQuote, quoteCtx } from '../src/lib/quotes';
import { QUOTES } from '../src/lib/quotes-data';
import { dailySummary, summaryFor } from '../src/lib/summary';
import { DEFAULT_SETTINGS, defaultMeta, type BandDay } from '../src/lib/types';

const FULL = {
  date: '2026-12-05',
  updated_at: '2026-12-05T20:00:00Z',
  steps: 8432,
  distance_m: 6100,
  active_kcal: 420,
  total_kcal: 2010,
  sleep: { start: '2026-12-04T22:40:00Z', end: '2026-12-05T05:55:00Z', minutes: 435, score: 82 },
  recharge: { status: 'good', ans: 1.5 },
  hr: { resting: 58, avg: 71, min: 49, max: 142 },
  workouts: [{ start: '2026-12-05T16:00:00Z', minutes: 30, sport: 'running', kcal: 250, avg_hr: 140, distance_m: 4200 }],
};
const body = (days: unknown[], extra: object = {}) => JSON.stringify({ server_time: '2026-12-06T08:00:00Z', last_polar_sync: '2026-12-06T07:30:00Z', days, ...extra });
const day = (date: string, o: Partial<BandDay> = {}): BandDay => ({
  date,
  updatedAt: `${date}T20:00:00Z`,
  steps: null,
  distanceM: null,
  activeKcal: null,
  totalKcal: null,
  sleep: null,
  recharge: null,
  hr: null,
  workouts: [],
  ...o,
});
const night = (minutes: number, score: number | null = null) => ({ start: '2026-12-05T21:00:00Z', end: '2026-12-06T04:00:00Z', minutes, score });
const t = (s: string) => new Date(s).getTime();

function make(over: Partial<AppData> = {}): AppData {
  return {
    settings: { ...DEFAULT_SETTINGS, onboarded: true, startKg: 90, injWeekday: 5 },
    meta: defaultMeta(t('2026-11-01T10:00')),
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

describe('ניתוח תשובת השרת', () => {
  it('יום מלא', () => {
    const r = parseDaysResponse(body([FULL]));
    expect(r.serverTime).toBe('2026-12-06T08:00:00Z');
    expect(r.lastPolarSync).toBe('2026-12-06T07:30:00Z');
    expect(r.days).toEqual([
      {
        date: '2026-12-05',
        updatedAt: '2026-12-05T20:00:00Z',
        steps: 8432,
        distanceM: 6100,
        activeKcal: 420,
        totalKcal: 2010,
        sleep: { start: '2026-12-04T22:40:00Z', end: '2026-12-05T05:55:00Z', minutes: 435, score: 82 },
        recharge: { status: 'good', ans: 1.5 },
        hr: { resting: 58, avg: 71, min: 49, max: 142 },
        workouts: [{ start: '2026-12-05T16:00:00Z', minutes: 30, sport: 'running', kcal: 250, avgHr: 140, distanceM: 4200 }],
      },
    ]);
  });

  it('null בכל שדה עליון', () => {
    const r = parseDaysResponse(
      body([{ date: '2026-12-05', updated_at: '2026-12-05T20:00:00Z', steps: null, distance_m: null, active_kcal: null, total_kcal: null, sleep: null, recharge: null, hr: null, workouts: [] }], {
        last_polar_sync: null,
      }),
    );
    expect(r.lastPolarSync).toBeNull();
    expect(r.days[0]).toEqual(day('2026-12-05'));
  });

  it('null בכל שדה פנימי, אחד אחד', () => {
    for (const key of ['steps', 'distance_m', 'active_kcal', 'total_kcal', 'sleep', 'recharge', 'hr'] as const) {
      const d = parseDay({ ...FULL, [key]: null })!;
      expect(d, key).not.toBeNull();
      expect(d.date).toBe('2026-12-05');
    }
    expect(parseDay({ ...FULL, sleep: { ...FULL.sleep, score: null } })!.sleep).toMatchObject({ minutes: 435, score: null });
    expect(parseDay({ ...FULL, recharge: { status: 'ok', ans: null } })!.recharge).toEqual({ status: 'ok', ans: null });
    expect(parseDay({ ...FULL, hr: { resting: null, avg: 70, min: null, max: null } })!.hr).toEqual({ resting: null, avg: 70, min: null, max: null });
    expect(parseDay({ ...FULL, hr: { resting: null, avg: null, min: null, max: null } })!.hr).toBeNull();
    const w = parseDay({ ...FULL, workouts: [{ start: '2026-12-05T16:00:00Z', minutes: 30, sport: 'yoga', kcal: null, avg_hr: null, distance_m: null }] })!.workouts[0];
    expect(w).toEqual({ start: '2026-12-05T16:00:00Z', minutes: 30, sport: 'yoga', kcal: null, avgHr: null, distanceM: null });
  });

  it('שדות חסרים, סוגים שגויים ורשומות פגומות לא מפילים', () => {
    const d = parseDay({ date: '2026-12-05', steps: '8000', sleep: { minutes: 400 }, hr: 'x', workouts: [null, { minutes: 20 }, { start: 'לא תאריך', minutes: 5 }, { start: '2026-12-05T10:00:00Z', minutes: 20 }] })!;
    expect(d.steps).toBeNull();
    expect(d.sleep).toBeNull(); // בלי התחלה וסוף
    expect(d.hr).toBeNull();
    expect(d.updatedAt).toBe('');
    expect(d.workouts).toEqual([{ start: '2026-12-05T10:00:00Z', minutes: 20, sport: 'other', kcal: null, avgHr: null, distanceM: null }]);
    expect(parseDay({ steps: 5 })).toBeNull();
    expect(parseDay({ date: '05/12/2026' })).toBeNull();
    expect(parseDaysResponse(body([FULL, null, { date: 'x' }, 7])).days).toHaveLength(1);
    expect(parseDaysResponse(JSON.stringify({ days: [] }))).toEqual({ serverTime: null, lastPolarSync: null, days: [] });
  });

  it('תשובה שאינה במבנה הצפוי נדחית', () => {
    expect(() => parseDaysResponse('<html>')).toThrow();
    expect(() => parseDaysResponse('{"error":"x"}')).toThrow();
    expect(() => parseDaysResponse('[]')).toThrow();
  });
});

describe('סנכרון', () => {
  it('ראשון: כל ההיסטוריה. אחר כך: since ובנוסף שלושת הימים האחרונים', () => {
    expect(syncQueries(null, '2026-12-06')).toEqual(['']);
    expect(syncQueries('2026-12-05T08:00:00+02:00', '2026-12-06')).toEqual(['?since=2026-12-05T08%3A00%3A00%2B02%3A00', '?from=2026-12-03&to=2026-12-06']);
  });

  it('מיזוג since: ימים חדשים נוספים, יום קיים מתעדכן, יום שלא הגיע נשאר', () => {
    const have = [day('2026-12-03', { steps: 5000 }), day('2026-12-04', { steps: 6000 }), day('2026-12-05', { steps: 1000 })];
    const m = mergeDays(have, [day('2026-12-05', { steps: 9000, updatedAt: '2026-12-05T23:00:00Z' }), day('2026-12-06', { steps: 300 })]);
    expect(m.all.map((d) => [d.date, d.steps])).toEqual([
      ['2026-12-03', 5000],
      ['2026-12-04', 6000],
      ['2026-12-05', 9000],
      ['2026-12-06', 300],
    ]);
    expect(m.changed.map((d) => d.date)).toEqual(['2026-12-05', '2026-12-06']);
  });

  it('רשומה ישנה יותר לא דורסת חדשה, ורשומה זהה לא נחשבת שינוי', () => {
    const have = [day('2026-12-05', { steps: 9000, updatedAt: '2026-12-05T23:00:00Z' })];
    expect(mergeDays(have, [day('2026-12-05', { steps: 1000, updatedAt: '2026-12-05T10:00:00Z' })]).all[0].steps).toBe(9000);
    expect(mergeDays(have, [{ ...have[0] }]).changed).toEqual([]);
    // אותו updated_at עם תוכן אחר (שלושת הימים האחרונים שנשלפים מחדש) — מתעדכן
    expect(mergeDays(have, [day('2026-12-05', { steps: 9500, updatedAt: '2026-12-05T23:00:00Z' })]).all[0].steps).toBe(9500);
  });

  it('תשובת since ותשובת שלושת הימים מתמזגות יחד, ו"עודכן לאחרונה" מתקדם', () => {
    const start = { band: [day('2026-12-01', { steps: 4000 })], bandMeta: { lastPolarSync: '2026-12-02T07:00:00Z' } };
    const r = applySync(start, {
      result: 'ok',
      bodies: [
        body([{ ...FULL, date: '2026-12-06', steps: 111 }], { last_polar_sync: '2026-12-06T07:30:00Z' }),
        body([{ ...FULL, date: '2026-12-05' }, { ...FULL, date: '2026-12-04', steps: 7000 }], { last_polar_sync: '2026-12-06T07:00:00Z' }),
      ],
    });
    expect(r.band.map((d) => d.date)).toEqual(['2026-12-01', '2026-12-04', '2026-12-05', '2026-12-06']);
    expect(r.changed).toHaveLength(3);
    expect(r.bandMeta.lastPolarSync).toBe('2026-12-06T07:30:00Z');
  });

  it('401: האסימון בוטל — הנתונים שכבר סונכרנו נשארים', () => {
    const start = { band: [day('2026-12-01', { steps: 4000 }), day('2026-12-02', { steps: 5000 })], bandMeta: { lastPolarSync: '2026-12-02T07:00:00Z' } };
    const r = applySync(start, { result: 'unauthorized', bodies: [] });
    expect(r.band).toEqual(start.band);
    expect(r.bandMeta).toEqual(start.bandMeta);
    expect(r.changed).toEqual([]);
  });

  it('כישלון רשת או גוף פגום: שקט, שום דבר לא נמחק', () => {
    const start = { band: [day('2026-12-01', { steps: 4000 })], bandMeta: { lastPolarSync: null } };
    expect(applySync(start, { result: 'network', bodies: [] }).band).toEqual(start.band);
    const r = applySync(start, { result: 'ok', bodies: ['<html>502</html>', '{"days":"x"}', body([{ ...FULL, date: '2026-12-02' }])] });
    expect(r.band.map((d) => d.date)).toEqual(['2026-12-01', '2026-12-02']);
  });
});

describe('המשפט של היום: חוקי הצמיד', () => {
  const none = new Set<string>();
  it('יום עם הרבה צעדים אתמול ← פרגון', () => {
    const data = make({ band: [day('2026-12-07', { steps: 12500 })] });
    const c = quoteCtx(data, '2026-12-08', '2026-12-08', none);
    expect(c.steps).toBe('big');
    expect(pickQuote(c, '2026-12-08', {}).id.startsWith('stepsBig:')).toBe(true);
  });
  it('הרבה ביחס לרגיל שלה גם נחשב', () => {
    const usual = Array.from({ length: 10 }, (_, i) => day(`2026-11-${String(20 + i).padStart(2, '0')}`, { steps: 5000 }));
    expect(quoteCtx(make({ band: [...usual, day('2026-12-07', { steps: 8200 })] }), '2026-12-08', '2026-12-08', none).steps).toBe('big');
    expect(quoteCtx(make({ band: [...usual, day('2026-12-07', { steps: 6000 })] }), '2026-12-08', '2026-12-08', none).steps).toBeNull();
  });
  it('על מעט צעדים לא אומרים כלום — אין חוק כזה', () => {
    const c = quoteCtx(make({ band: [day('2026-12-07', { steps: 300 })] }), '2026-12-08', '2026-12-08', none);
    expect(c.steps).toBeNull();
    expect(categories(c)).toEqual(['general']);
    expect(Object.keys(QUOTES).some((k) => /stepsLow|stepsFew/i.test(k))).toBe(false);
  });
  it('לילה קצר ← משפט עדין; לילה ארוך או ציון גבוה ← חגיגה; לילה רגיל ← כלום', () => {
    const ctxFor = (minutes: number, score: number | null = null) => quoteCtx(make({ band: [day('2026-12-08', { sleep: night(minutes, score) })] }), '2026-12-08', '2026-12-08', none);
    expect(ctxFor(300).sleep).toBe('short');
    expect(pickQuote(ctxFor(300), '2026-12-08', {}).id.startsWith('sleepShort:')).toBe(true);
    expect(ctxFor(480).sleep).toBe('good');
    expect(ctxFor(400, 90).sleep).toBe('good');
    expect(ctxFor(400).sleep).toBeNull();
    // בלי רשומה להיום משתמשים בלילה של אתמול
    expect(quoteCtx(make({ band: [day('2026-12-07', { sleep: night(310) })] }), '2026-12-08', '2026-12-08', none).sleep).toBe('short');
  });
  it('מקומם בסדר העדיפות: אחרי מגמה שבועית, לפני המים', () => {
    expect(categories({ ...EMPTY_CTX, trend: 'down', steps: 'big', sleep: 'short', water: 'good' })).toEqual(['trendDown', 'stepsBig', 'sleepShort', 'waterGood', 'general']);
    expect(categories({ ...EMPTY_CTX, injectToday: true, side: 'ימין', sleep: 'good' })[0]).toBe('injectDay');
  });
  it('לפחות 40 משפטים חדשים, בלי נזיפה ובלי הערה על מעט', () => {
    const fresh = [...QUOTES.sleepShort, ...QUOTES.sleepGood, ...QUOTES.stepsBig];
    expect(fresh.length).toBeGreaterThanOrEqual(40);
    for (const q of fresh) for (const w of ['צריכה', 'חייבת', 'מעט מדי', 'לא מספיק', 'חבל']) expect(q.includes(w), `${q} ← ${w}`).toBe(false);
  });
  it('בלי צמיד שום דבר לא משתנה', () => {
    const c = quoteCtx(make(), '2026-12-08', '2026-12-08', none);
    expect(c.steps).toBeNull();
    expect(c.sleep).toBeNull();
  });
});

const rich = make({
  weights: [
    { date: '2026-11-28', kg: 88.4 },
    { date: '2026-12-06', kg: 88.0 },
    { date: '2026-12-09', kg: 87.3 },
  ],
  injections: [{ at: t('2026-12-06T09:00'), doseMg: 5, side: 'right', site: 'belly' }],
  drinks: [{ at: t('2026-12-06T10:00'), ml: 1400, kind: 'free' }],
  foods: [
    { date: '2026-12-06', meal: 'breakfast', at: t('2026-12-06T08:00'), name: 'קפה הפוך', grams: 250, kcal: 100, protein: 6.5, amount: 1, unit: 'כוס' },
    { date: '2026-12-06', meal: 'lunch', at: t('2026-12-06T13:00'), name: 'חזה עוף', grams: 150, kcal: 248, protein: 46.5, amount: 150, unit: 'גרם' },
  ],
  feelings: [
    { at: t('2026-12-06T18:00'), tags: ['בחילה', 'עייפות'], level: 2, note: 'אחרי\nהצהריים' },
    { at: t('2026-12-07T09:00'), tags: ['בחילה'], level: 1 },
  ],
  band: [
    day('2026-12-06', {
      steps: 8432,
      sleep: night(435, 82),
      hr: { resting: 58, avg: 71, min: 49, max: 142 },
      workouts: [{ start: '2026-12-06T16:00:00Z', minutes: 30, sport: 'running', kcal: 250, avgHr: 140, distanceM: 4200 }],
    }),
    day('2026-12-07', { steps: 4000, sleep: night(380), hr: { resting: null, avg: 75, min: null, max: null } }),
    day('2026-12-08', { steps: 6000, hr: { resting: null, avg: 68, min: 50, max: 120 } }),
  ],
});

describe('ייצוא לניתוח', () => {
  const text = weekExport(rich, '2026-12-06');
  const block = (title: string) => text.split('\n\n').find((b) => b.startsWith(title))!.split('\n');
  it('כותרת ושבעה ימים, יום אחרי יום', () => {
    expect(text.split('\n').slice(0, 3)).toEqual(['מסיבה בתחת שלי — ייצוא לניתוח', 'שבוע 06.12.26–12.12.26', 'יעד מים יומי: 2.0 ליטר']);
    const days = text.split('\n').filter((l) => l.startsWith('יום '));
    expect(days).toEqual(['יום ראשון 06.12.26', 'יום שני 07.12.26', 'יום שלישי 08.12.26', 'יום רביעי 09.12.26', 'יום חמישי 10.12.26', 'יום שישי 11.12.26', 'יום שבת 12.12.26']);
  });
  it('יום מלא: כל השדות', () => {
    expect(block('יום ראשון')).toEqual([
      'יום ראשון 06.12.26',
      'משקל: 88.0 ק"ג',
      'מים: 1.6 ליטר',
      'ארוחות:',
      '  בוקר: קפה הפוך (1 כוס, 100 קק"ל, 6.5 ג\' חלבון)',
      '  צהריים: חזה עוף (150 גרם, 248 קק"ל, 46.5 ג\' חלבון)',
      '  סה"כ: 348 קק"ל, 53 ג\' חלבון',
      'זריקה: 5 מ"ג, צד ימין',
      'הרגשה: בחילה, עייפות (בינוני) — אחרי הצהריים',
      'צעדים: 8,432',
      "שינה: 7 שע' 15 ד' (ציון 82)",
      'דופק ממוצע: 71',
      'דופק מנוחה: 58',
      'אימונים: ריצה 30 ד\' (250 קק"ל, דופק ממוצע 140, 4.2 ק"מ)',
    ]);
  });
  it('יום בלי דופק מנוחה: הממוצע מופיע, והמנוחה מסומנת כחסרה', () => {
    const b = block('יום שני');
    expect(b).toContain('דופק ממוצע: 75');
    expect(b).toContain('דופק מנוחה: אין נתון');
  });
  it('יום ריק: אותו מבנה, בלי להמציא נתונים', () => {
    expect(block('יום שבת')).toEqual(['יום שבת 12.12.26', 'משקל: לא נרשם', 'מים: לא נרשם', 'ארוחות: לא נרשם', 'זריקה: לא', 'הרגשה: לא נרשם', 'צעדים: אין נתון', 'שינה: אין נתון', 'דופק ממוצע: אין נתון', 'דופק מנוחה: אין נתון', 'אימונים: אין']);
  });
  it('טקסט פשוט בלבד', () => {
    expect(text).not.toMatch(/[<>{}*#|]/);
  });
});

describe('סיכומים ודפוסים עם נתוני צמיד', () => {
  const line = (s: { lines: { label: string; value: string }[] }, label: string) => s.lines.find((l) => l.label === label)?.value;
  it('סיכום יומי: שורות צעדים, שינה ודופק מנוחה רק כשיש נתונים', () => {
    const s = dailySummary(rich, '2026-12-06');
    expect(line(s, 'צעדים')).toBe('8,432');
    expect(line(s, 'שינה')).toBe("7 שע' 15 ד' · ציון 82");
    expect(line(s, 'דופק ממוצע')).toBe('71');
    expect(line(s, 'דופק מנוחה')).toBe('58');
    // ברוב הימים אין דופק מנוחה: מוצג רק הממוצע
    expect(line(dailySummary(rich, '2026-12-07'), 'דופק ממוצע')).toBe('75');
    expect(line(dailySummary(rich, '2026-12-07'), 'דופק מנוחה')).toBeUndefined();
    const partial = dailySummary(rich, '2026-12-08');
    expect(line(partial, 'צעדים')).toBe('6,000');
    expect(line(partial, 'שינה')).toBeUndefined();
    expect(line(dailySummary(rich, '2026-12-10'), 'צעדים')).toBeUndefined();
  });
  it('סיכום שבועי וחודשי: ממוצעים', () => {
    const w = summaryFor(rich, 'weekly', 0, '2026-12-12');
    expect(line(w, 'ממוצע צעדים ביום')).toBe('6,144');
    expect(line(w, 'ממוצע שינה בלילה')).toBe("6 שע' 48 ד'");
    expect(line(w, 'דופק ממוצע')).toBe('71'); // (71 + 75 + 68) / 3
    expect(line(w, 'דופק מנוחה ממוצע')).toBe('58'); // רק מהיום היחיד שיש בו
    expect(line(summaryFor(rich, 'monthly', 0, '2026-12-12'), 'ממוצע צעדים ביום')).toBe('6,144');
    expect(line(summaryFor(make(), 'weekly', 0, '2026-12-12'), 'ממוצע צעדים ביום')).toBeUndefined();
  });
  it('ממוצעים מתעלמים מימים בלי הנתון', () => {
    expect(bandAverages(rich.band, '2026-12-06', '2026-12-12')).toEqual({ days: 3, steps: 6144, sleepMin: 407.5, avgHr: 214 / 3, restingHr: 58 });
    expect(fmtDuration(435)).toBe("7 שע' 15 ד'");
    expect(fmtDuration(45)).toBe("45 ד'");
    expect(fmtDuration(480)).toBe("8 שע'");
  });
  it('שינה מול שינוי משקל, שבוע אחרי שבוע', () => {
    const rows = sleepVsWeight(rich, '2026-12-12');
    expect(rows[0]).toEqual({ from: '2026-12-06', to: '2026-12-12', sleepMin: 407.5, weightChange: -1.1 });
    // שבוע בלי צמיד ובלי שקילות לא מופיע
    expect(rows.every((r) => r.sleepMin != null || r.weightChange != null)).toBe(true);
  });
  it('הימים שאחרי הזריקה: צעדים, שינה וההרגשה שדווחה', () => {
    const rows = afterInjection(rich);
    expect(rows.map((r) => r.offset)).toEqual([0, 1, 2]);
    expect(rows[0]).toEqual({ offset: 0, steps: 8432, sleepMin: 435, days: 1, tags: [['בחילה', 1], ['עייפות', 1]] });
    expect(rows[1]).toMatchObject({ steps: 4000, sleepMin: 380, tags: [['בחילה', 1]] });
    expect(rows[2]).toMatchObject({ steps: 6000, sleepMin: null, tags: [] });
    expect(afterInjection(make({ band: rich.band }))).toEqual([]); // בלי זריקה אין מה להציג
  });
});
