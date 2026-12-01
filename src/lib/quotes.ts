// המשפט של היום: מנוע חוקים מקומי שבוחר משפט אחד ליום לפי הנתונים.
import { addDays, dayKey, diffDays, weekdayOf } from './dates';
import type { AppData } from './db';
import { lastInjectionDay, nextInjectionDate, opposite, suggestedSide } from './logic';
import { QUOTES, type QuoteCat } from './quotes-data';
import { STREAK_MARKS, STREAK_WHAT, dayStreak, doneDays, type StreakKind } from './streaks';
import { SIDE_LABEL, type DayKey, type QuotePick } from './types';
import { waterByDay } from './water';

export const NO_REPEAT_DAYS = 30;
/** כמה ימים קדימה בוחרים משפט (בשביל תזכורות השקילה שכבר מתוזמנות) */
export const QUOTE_DAYS_AHEAD = 21;
/** ספים לחוקי הצמיד */
export const BIG_STEPS = 10000;
export const SHORT_NIGHT_MIN = 6 * 60;
export const GOOD_NIGHT_MIN = 7.5 * 60;

export interface QuoteCtx {
  injectToday: boolean;
  injectTomorrow: boolean;
  side: string;
  milestoneKg: number | null;
  streakRisk: { what: string; n: number } | null;
  streakRecord: { what: string; n: number } | null;
  trend: 'down' | 'steady' | null;
  water: 'good' | 'low' | null;
  /** מהצמיד: הלילה האחרון, והצעדים של אתמול. אין מצב "מעט צעדים" — על זה לא מעירים. */
  sleep: 'short' | 'good' | null;
  steps: 'big' | null;
}

export const EMPTY_CTX: QuoteCtx = {
  injectToday: false,
  injectTomorrow: false,
  side: '',
  milestoneKg: null,
  streakRisk: null,
  streakRecord: null,
  trend: null,
  water: null,
  sleep: null,
  steps: null,
};

/** סדר העדיפות: זריקה → אבן דרך במשקל → רצף → מגמה שבועית → צעדים ושינה מהצמיד → מים של אתמול → חיזוק כללי */
export function categories(c: QuoteCtx): QuoteCat[] {
  const out: QuoteCat[] = [];
  if (c.injectToday) out.push('injectDay');
  else if (c.injectTomorrow) out.push('injectEve');
  if (c.milestoneKg != null) out.push('milestone');
  if (c.streakRisk) out.push('streakRisk');
  if (c.streakRecord) out.push('streakRecord');
  if (c.trend === 'down') out.push('trendDown');
  if (c.trend === 'steady') out.push('trendSteady');
  if (c.steps === 'big') out.push('stepsBig');
  if (c.sleep === 'short') out.push('sleepShort');
  if (c.sleep === 'good') out.push('sleepGood');
  if (c.water === 'good') out.push('waterGood');
  if (c.water === 'low') out.push('waterLow');
  out.push('general');
  return out;
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const fmtNum = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

function render(cat: QuoteCat, text: string, c: QuoteCtx): string | null {
  const streak = cat === 'streakRisk' ? c.streakRisk : cat === 'streakRecord' ? c.streakRecord : null;
  const out = text
    .replaceAll('{side}', c.side)
    .replaceAll('{kg}', c.milestoneKg != null ? fmtNum(c.milestoneKg) : '')
    .replaceAll('{n}', streak ? String(streak.n) : '')
    .replaceAll('{what}', streak ? streak.what : '');
  return /\{\w+\}/.test(out) ? null : out;
}

/**
 * בוחר משפט ליום. משפט שהופיע ב-30 הימים שסביב היום לא נבחר שוב;
 * אם בקטגוריה לא נשאר משפט פנוי, עוברים לקטגוריה הבאה בסדר העדיפות.
 */
export function pickQuote(ctx: QuoteCtx, day: DayKey, plan: Record<DayKey, QuotePick>): QuotePick {
  const taken = new Set<string>();
  for (const [k, p] of Object.entries(plan)) {
    if (k !== day && Math.abs(diffDays(k, day)) < NO_REPEAT_DAYS) taken.add(p.id);
  }
  for (const cat of categories(ctx)) {
    const list = QUOTES[cat];
    const free: number[] = [];
    for (let i = 0; i < list.length; i++) if (!taken.has(`${cat}:${i}`)) free.push(i);
    if (!free.length) continue;
    const start = hash(`${day}|${cat}`) % free.length;
    for (let j = 0; j < free.length; j++) {
      const i = free[(start + j) % free.length];
      const text = render(cat, list[i], ctx);
      if (text) return { id: `${cat}:${i}`, text };
    }
  }
  // לא אמור לקרות: במאגר הכללי יש יותר משפטים מימי החלון
  return { id: 'general:0', text: QUOTES.general[0] };
}

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** ההקשר לבחירת המשפט של יום נתון, לפי מה שידוע כרגע */
export function quoteCtx(data: AppData, day: DayKey, today: DayKey, rest: Set<DayKey>): QuoteCtx {
  const s = data.settings;
  const c: QuoteCtx = { ...EMPTY_CTX };

  // זריקה: יום הזריקה הבא, ואחריו כל שבוע
  const first = nextInjectionDate(lastInjectionDay(data.injections, data.meta.seedLastInjection), s.injWeekday, today);
  const firstSide = suggestedSide(data.injections, s);
  for (const [target, key] of [[day, 'injectToday'], [addDays(day, 1), 'injectTomorrow']] as const) {
    const d = diffDays(first, target);
    // באיחור (יום הזריקה כבר עבר ועוד לא סומן): היום עדיין יום זריקה
    const due = (d >= 0 && d % 7 === 0) || (key === 'injectToday' && target === today && first < today);
    if (!due) continue;
    c[key] = true;
    const k = first < today ? 0 : Math.max(0, Math.round(d / 7));
    c.side = SIDE_LABEL[s.rotation && k % 2 === 1 ? opposite(firstSide) : firstSide];
    break;
  }

  // מעבר ליום-יומיים קדימה אין נתונים: רק זריקה או חיזוק כללי
  if (diffDays(today, day) > 1) return c;
  const prev = addDays(day, -1);

  // אבן דרך: השקילה של אתמול חצתה קילו עגול חדש מאז ההתחלה
  const start = s.startKg ?? data.weights[0]?.kg ?? null;
  const yest = data.weights.find((w) => w.date === prev);
  if (start != null && yest) {
    const before = data.weights.filter((w) => w.date < prev).map((w) => w.kg);
    const bestBefore = Math.floor(Math.max(0, start - Math.min(start, ...before)) + 1e-9);
    const now = Math.floor(start - yest.kg + 1e-9);
    if (now > bestBefore && now >= 1) c.milestoneKg = now;
  }

  // רצפים: יום לפני אבן דרך — תזכורת; יום אחרי שיא באבן דרך — חגיגה
  const isRest = (k: DayKey) => rest.has(k) || weekdayOf(k) === 6;
  for (const kind of ['weigh', 'water', 'meals'] as Exclude<StreakKind, 'inject'>[]) {
    const skip = kind === 'weigh' ? (k: DayKey) => isRest(k) || !s.weighDays.includes(weekdayOf(k)) : isRest;
    if (skip(day)) continue;
    const st = dayStreak(doneDays(data, kind), day, skip);
    if (st.doneToday) continue;
    const n = st.current;
    if (!c.streakRecord && n >= 3 && n === st.best && STREAK_MARKS.includes(n)) {
      c.streakRecord = { what: STREAK_WHAT[kind], n };
    } else if (!c.streakRisk && n >= 2 && STREAK_MARKS.includes(n + 1)) {
      c.streakRisk = { what: STREAK_WHAT[kind], n };
    }
  }

  // מגמה שבועית: רק ביום ראשון, השבוע שנגמר מול השבוע שלפניו
  if (weekdayOf(day) === 0) {
    const inRange = (a: number, b: number) =>
      data.weights.filter((w) => w.date >= addDays(day, a) && w.date <= addDays(day, b)).map((w) => w.kg);
    const last = inRange(-7, -1);
    const before = inRange(-14, -8);
    if (last.length && before.length) c.trend = avg(last) - avg(before) <= -0.1 ? 'down' : 'steady';
  }

  // צמיד: יום עם הרבה צעדים אתמול, והלילה האחרון (קצר או טוב). על יום רגיל או שקט לא אומרים כלום.
  const bandPrev = data.band.find((b) => b.date === prev);
  const steps = bandPrev?.steps ?? null;
  if (steps != null) {
    const past = data.band.filter((b) => b.date < prev && b.date >= addDays(prev, -30) && b.steps != null).map((b) => b.steps as number);
    const usual = past.length >= 7 ? avg(past) : null;
    if (steps >= BIG_STEPS || (usual != null && steps >= 8000 && steps >= usual * 1.3)) c.steps = 'big';
  }
  const night = (data.band.find((b) => b.date === day) ?? bandPrev)?.sleep ?? null;
  if (night) {
    if (night.minutes < SHORT_NIGHT_MIN) c.sleep = 'short';
    else if (night.minutes >= GOOD_NIGHT_MIN || (night.score ?? 0) >= 85) c.sleep = 'good';
  }

  // מים של אתמול (לא אחרי שבת/חג, ורק אם היא משתמשת ברישום המים)
  if (!isRest(prev)) {
    const byDay = waterByDay(data);
    const ml = byDay.get(prev) ?? 0;
    let recent = false;
    for (let i = 1; i <= 7; i++) if ((byDay.get(addDays(day, -i)) ?? 0) > 0) recent = true;
    if (ml >= s.waterGoalMl) c.water = 'good';
    else if (recent) c.water = 'low';
  }
  return c;
}

/**
 * מעדכן את תוכנית המשפטים: ימים שעברו נשמרים (60 יום אחורה), המשפט של היום נקבע פעם אחת
 * ולא משתנה, והימים הבאים מחושבים מחדש לפי הנתונים העדכניים.
 */
export function planQuotes(data: AppData, today: DayKey, rest: Set<DayKey>): Record<DayKey, QuotePick> {
  const plan: Record<DayKey, QuotePick> = {};
  const oldest = addDays(today, -60);
  for (const [k, p] of Object.entries(data.meta.quotePlan ?? {})) {
    if (k >= oldest && k <= today && p && typeof p.id === 'string' && typeof p.text === 'string') plan[k] = p;
  }
  for (let i = 0; i <= QUOTE_DAYS_AHEAD; i++) {
    const day = addDays(today, i);
    if (i === 0 && plan[day]) continue;
    plan[day] = pickQuote(quoteCtx(data, day, today, rest), day, plan);
  }
  return plan;
}

export function samePlan(a: Record<DayKey, QuotePick>, b: Record<DayKey, QuotePick>): boolean {
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return false;
  return ka.every((k) => b[k] && a[k].id === b[k].id && a[k].text === b[k].text);
}

export function quoteOf(plan: Record<DayKey, QuotePick>, day: DayKey): string {
  return plan[day]?.text ?? QUOTES.general[hash(day) % QUOTES.general.length];
}

export const todayKey = () => dayKey(new Date());
