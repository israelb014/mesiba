import { describe, expect, it } from 'vitest';
import type { AppData } from '../src/lib/db';
import { addDays } from '../src/lib/dates';
import { QUOTES } from '../src/lib/quotes-data';
import { EMPTY_CTX, NO_REPEAT_DAYS, categories, pickQuote, planQuotes, quoteCtx, type QuoteCtx } from '../src/lib/quotes';
import { DEFAULT_SETTINGS, defaultMeta, type Injection, type QuotePick } from '../src/lib/types';

const inj = (day: string, side: 'left' | 'right' = 'left'): Injection => ({ at: new Date(`${day}T09:00`).getTime(), doseMg: 2.5, side, site: 'belly' });
const water = (day: string, ml: number) => ({ at: new Date(`${day}T10:00`).getTime(), ml, kind: 'free' as const });

function make(over: Partial<AppData> = {}): AppData {
  return {
    settings: { ...DEFAULT_SETTINGS, onboarded: true, startKg: 90, injWeekday: 3 },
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
const ctx = (o: Partial<QuoteCtx>): QuoteCtx => ({ ...EMPTY_CTX, ...o });
const catOf = (p: QuotePick) => p.id.split(':')[0];
const none = new Set<string>();

describe('מאגר המשפטים', () => {
  const all = Object.values(QUOTES).flat();
  it('לפחות 150 משפטים, כולם שונים', () => {
    expect(all.length).toBeGreaterThanOrEqual(150);
    expect(new Set(all).size).toBe(all.length);
  });
  it('משפטי הזריקה כוללים את הצד, ואבני הדרך את הקילוגרמים', () => {
    for (const q of [...QUOTES.injectDay, ...QUOTES.injectEve]) expect(q).toContain('{side}');
    for (const q of QUOTES.milestone) expect(q).toContain('{kg}');
    for (const q of [...QUOTES.streakRisk, ...QUOTES.streakRecord]) expect(q).toContain('{n}');
  });
  it('חוק הברזל: שום משפט לא נוגע בגוף, במראה או באוכל', () => {
    const banned = ['אוכל', 'אכלת', 'דיאטה', 'קלוריות', 'רזה', 'שמנה', 'גזרה', 'מידה', 'בטן', 'ירכיים', 'רעבה', 'מראה', 'יפה יותר'];
    for (const q of all) for (const w of banned) expect(q.includes(w), `${q} ← ${w}`).toBe(false);
  });
  it('במאגר הכללי יש יותר משפטים מחלון אי-החזרה', () => {
    expect(QUOTES.general.length).toBeGreaterThan(NO_REPEAT_DAYS);
  });
});

describe('סדר העדיפות', () => {
  it('זריקה ← אבן דרך ← רצף ← מגמה ← מים ← כללי', () => {
    const full = ctx({ injectToday: true, side: 'ימין', milestoneKg: 5, streakRisk: { what: 'מים', n: 6 }, streakRecord: { what: 'שקילות', n: 7 }, trend: 'down', water: 'good' });
    expect(categories(full)).toEqual(['injectDay', 'milestone', 'streakRisk', 'streakRecord', 'trendDown', 'waterGood', 'general']);
    expect(categories(ctx({ injectTomorrow: true, trend: 'steady', water: 'low' }))).toEqual(['injectEve', 'trendSteady', 'waterLow', 'general']);
    expect(categories(EMPTY_CTX)).toEqual(['general']);
  });
  it('ביום זריקה המשפט כולל את הצד', () => {
    const p = pickQuote(ctx({ injectToday: true, side: 'ימין', water: 'good' }), '2026-12-09', {});
    expect(catOf(p)).toBe('injectDay');
    expect(p.text).toContain('ימין');
    expect(p.text).not.toMatch(/\{\w+\}/);
  });
  it('אבן דרך ורצף ממלאים את המספרים', () => {
    const m = pickQuote(ctx({ milestoneKg: 5 }), '2026-12-10', {});
    expect(catOf(m)).toBe('milestone');
    expect(m.text).toContain('5 ק"ג');
    const s = pickQuote(ctx({ streakRecord: { what: 'מים', n: 7 } }), '2026-12-10', {});
    expect(catOf(s)).toBe('streakRecord');
    expect(s.text).toContain('7');
    expect(s.text).not.toMatch(/\{\w+\}/);
  });
  it('שבוע בלי ירידה מקבל משפט מעודד, לא משפט ירידה', () => {
    expect(catOf(pickQuote(ctx({ trend: 'steady' }), '2026-12-13', {}))).toBe('trendSteady');
    expect(catOf(pickQuote(ctx({ trend: 'down' }), '2026-12-13', {}))).toBe('trendDown');
  });
});

describe('בלי חזרות', () => {
  it('אותו משפט לא חוזר בתוך 30 יום, גם כשכל יום באותה קטגוריה', () => {
    const plan: Record<string, QuotePick> = {};
    let day = '2026-01-01';
    for (let i = 0; i < 200; i++, day = addDays(day, 1)) plan[day] = pickQuote(ctx({ water: i % 2 ? 'good' : 'low' }), day, plan);
    const days = Object.keys(plan).sort();
    for (let i = 0; i < days.length; i++) {
      for (let j = Math.max(0, i - NO_REPEAT_DAYS + 1); j < i; j++) {
        expect(plan[days[i]].id, `${days[j]} / ${days[i]}`).not.toBe(plan[days[j]].id);
        expect(plan[days[i]].text).not.toBe(plan[days[j]].text);
      }
    }
  });
  it('כשהקטגוריה מוצתה עוברים לבאה בתור', () => {
    const plan: Record<string, QuotePick> = {};
    QUOTES.waterGood.forEach((_, i) => (plan[addDays('2026-12-01', i)] = { id: `waterGood:${i}`, text: 'x' }));
    const p = pickQuote(ctx({ water: 'good' }), addDays('2026-12-01', QUOTES.waterGood.length), plan);
    expect(catOf(p)).toBe('general');
  });
  it('הבחירה יציבה: אותם נתונים נותנים אותו משפט', () => {
    const c = ctx({ water: 'low' });
    expect(pickQuote(c, '2026-12-10', {})).toEqual(pickQuote(c, '2026-12-10', {}));
  });
});

describe('ההקשר מתוך הנתונים', () => {
  it('יום זריקה וערב זריקה, עם הצד הנכון', () => {
    // זריקה אחרונה ברביעי 02.12 בצד שמאל → הבאה ברביעי 09.12 בצד ימין
    const data = make({ injections: [inj('2026-12-02', 'left')] });
    expect(quoteCtx(data, '2026-12-09', '2026-12-09', none)).toMatchObject({ injectToday: true, side: 'ימין' });
    expect(quoteCtx(data, '2026-12-08', '2026-12-08', none)).toMatchObject({ injectToday: false, injectTomorrow: true, side: 'ימין' });
    expect(quoteCtx(data, '2026-12-07', '2026-12-07', none)).toMatchObject({ injectToday: false, injectTomorrow: false });
    // שבוע אחר כך, בתכנון קדימה, הצד מתחלף שוב
    expect(quoteCtx(data, '2026-12-16', '2026-12-08', none)).toMatchObject({ injectToday: true, side: 'שמאל' });
  });
  it('אבן דרך: השקילה של אתמול חצתה קילו עגול חדש', () => {
    const data = make({
      weights: [
        { date: '2026-12-01', kg: 87.3 },
        { date: '2026-12-07', kg: 86.9 },
      ],
    });
    expect(quoteCtx(data, '2026-12-08', '2026-12-08', none).milestoneKg).toBe(3);
    // בלי חצייה חדשה אין אבן דרך
    const flat = make({ weights: [{ date: '2026-12-01', kg: 87.3 }, { date: '2026-12-07', kg: 87.1 }] });
    expect(quoteCtx(flat, '2026-12-08', '2026-12-08', none).milestoneKg).toBeNull();
    // וגם לא יומיים אחרי
    expect(quoteCtx(data, '2026-12-09', '2026-12-09', none).milestoneKg).toBeNull();
  });
  it('רצף: יום לפני אבן דרך מזכירים, ויום אחרי שיא חוגגים', () => {
    const days = (from: string, n: number) => Array.from({ length: n }, (_, i) => water(addDays(from, i), 2000));
    // 6 ימי מים ברצף (ראשון עד שישי), היום ראשון: היום השביעי
    const six = make({ drinks: days('2026-12-06', 6) });
    expect(quoteCtx(six, '2026-12-13', '2026-12-13', new Set(['2026-12-12'])).streakRisk).toEqual({ what: 'מים', n: 6 });
    // 7 ימים ברצף, שיא אישי
    const seven = make({ drinks: days('2026-11-29', 6).concat(water('2026-12-06', 2000)) });
    expect(quoteCtx(seven, '2026-12-07', '2026-12-07', new Set(['2026-12-05'])).streakRecord).toEqual({ what: 'מים', n: 7 });
  });
  it('מגמה שבועית רק ביום ראשון', () => {
    const data = make({
      weights: [
        { date: '2026-12-01', kg: 88 },
        { date: '2026-12-08', kg: 87.2 },
      ],
    });
    expect(quoteCtx(data, '2026-12-13', '2026-12-13', none).trend).toBe('down'); // ראשון
    expect(quoteCtx(data, '2026-12-14', '2026-12-14', none).trend).toBeNull(); // שני
    const up = make({ weights: [{ date: '2026-12-01', kg: 88 }, { date: '2026-12-08', kg: 88.4 }] });
    expect(quoteCtx(up, '2026-12-13', '2026-12-13', none).trend).toBe('steady');
  });
  it('מים של אתמול', () => {
    expect(quoteCtx(make({ drinks: [water('2026-12-07', 2100)] }), '2026-12-08', '2026-12-08', none).water).toBe('good');
    expect(quoteCtx(make({ drinks: [water('2026-12-07', 600)] }), '2026-12-08', '2026-12-08', none).water).toBe('low');
    // מי שלא רושמת מים בכלל לא מקבלת הערה עליהם
    expect(quoteCtx(make(), '2026-12-08', '2026-12-08', none).water).toBeNull();
    // אחרי שבת לא מעירים על המים של אתמול
    expect(quoteCtx(make({ drinks: [water('2026-12-11', 500)] }), '2026-12-13', '2026-12-13', new Set(['2026-12-12'])).water).toBeNull();
  });
});

describe('תוכנית המשפטים', () => {
  it('המשפט של היום נקבע פעם אחת, ויש משפט לכל יום מתוזמן קדימה', () => {
    const data = make({ injections: [inj('2026-12-02')] });
    const plan = planQuotes(data, '2026-12-07', none);
    expect(Object.keys(plan)).toHaveLength(22);
    expect(catOf(plan['2026-12-09'])).toBe('injectDay');
    expect(catOf(plan['2026-12-08'])).toBe('injectEve');
    // אחרי שתייה, המשפט של היום לא משתנה
    const later = { ...data, meta: { ...data.meta, quotePlan: plan }, drinks: [water('2026-12-06', 2500)] };
    expect(planQuotes(later, '2026-12-07', none)['2026-12-07']).toEqual(plan['2026-12-07']);
    // אין חזרות בתוך התוכנית
    const ids = Object.values(plan).map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('היסטוריה ישנה מ-60 יום נמחקת', () => {
    const data = make();
    data.meta.quotePlan = { '2026-09-01': { id: 'general:0', text: 'ישן' }, '2026-12-01': { id: 'general:1', text: 'קרוב' } };
    const plan = planQuotes(data, '2026-12-07', none);
    expect(plan['2026-09-01']).toBeUndefined();
    expect(plan['2026-12-01'].text).toBe('קרוב');
  });
});
