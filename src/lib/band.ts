// נתוני הצמיד: ניתוח תשובת השרת, מיזוג לפי updated_at, ותצוגה. הרשת עצמה בצד הנייטיב (האסימון לא מגיע לכאן).
import { addDays } from './dates';
import type { BandDay, BandMeta, BandWorkout, DayKey } from './types';

export type BandConnection = 'none' | 'connected' | 'revoked';
export type SyncResult = 'ok' | 'network' | 'unauthorized' | 'none';

export interface BandStatus {
  state: BandConnection;
  host: string | null;
  lastSyncAt: number | null;
}

export interface DaysResponse {
  serverTime: string | null;
  lastPolarSync: string | null;
  days: BandDay[];
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const int = (v: unknown): number | null => {
  const n = num(v);
  return n == null || n < 0 ? null : Math.round(n);
};
/** מחרוזת זמן ISO תקינה, או null */
const iso = (v: unknown): string | null => (typeof v === 'string' && Number.isFinite(Date.parse(v)) ? v : null);

function workout(raw: unknown): BandWorkout | null {
  if (!isObj(raw)) return null;
  const start = iso(raw.start);
  const minutes = int(raw.minutes);
  if (!start || minutes == null) return null;
  return {
    start,
    minutes,
    sport: typeof raw.sport === 'string' && raw.sport.trim() ? raw.sport.trim().slice(0, 40) : 'other',
    kcal: int(raw.kcal),
    avgHr: int(raw.avg_hr),
    distanceM: int(raw.distance_m),
  };
}

/** יום אחד מהתשובה. כל שדה יכול להיות null או חסר; יום בלי תאריך תקין נזרק. */
export function parseDay(raw: unknown): BandDay | null {
  if (!isObj(raw) || typeof raw.date !== 'string' || !DAY_RE.test(raw.date)) return null;
  let sleep: BandDay['sleep'] = null;
  if (isObj(raw.sleep)) {
    const start = iso(raw.sleep.start);
    const end = iso(raw.sleep.end);
    const minutes = int(raw.sleep.minutes);
    if (start && end && minutes != null) sleep = { start, end, minutes, score: int(raw.sleep.score) };
  }
  let recharge: BandDay['recharge'] = null;
  if (isObj(raw.recharge) && typeof raw.recharge.status === 'string' && raw.recharge.status.trim()) {
    recharge = { status: raw.recharge.status.trim().slice(0, 40), ans: num(raw.recharge.ans) };
  }
  let hr: BandDay['hr'] = null;
  if (isObj(raw.hr)) {
    hr = { resting: int(raw.hr.resting), avg: int(raw.hr.avg), min: int(raw.hr.min), max: int(raw.hr.max) };
    if (hr.resting == null && hr.avg == null && hr.min == null && hr.max == null) hr = null;
  }
  return {
    date: raw.date,
    updatedAt: iso(raw.updated_at) ?? '',
    steps: int(raw.steps),
    distanceM: int(raw.distance_m),
    activeKcal: int(raw.active_kcal),
    totalKcal: int(raw.total_kcal),
    sleep,
    recharge,
    hr,
    workouts: Array.isArray(raw.workouts) ? raw.workouts.map(workout).filter((w): w is BandWorkout => !!w) : [],
  };
}

/** מנתח תשובה של GET /api/mesiba/v1/days. זורק אם זו לא תשובה במבנה הצפוי. */
export function parseDaysResponse(text: string): DaysResponse {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('תשובת השרת אינה JSON');
  }
  if (!isObj(raw) || !Array.isArray(raw.days)) throw new Error('תשובת השרת במבנה לא צפוי');
  return {
    serverTime: iso(raw.server_time),
    lastPolarSync: iso(raw.last_polar_sync),
    days: raw.days.map(parseDay).filter((d): d is BandDay => !!d),
  };
}

const stamp = (d: BandDay) => (d.updatedAt ? Date.parse(d.updatedAt) : 0);

/**
 * מיזוג ימים שהגיעו (since או שלושת הימים האחרונים) לתוך מה שכבר שמור:
 * יום חדש נוסף; יום קיים מוחלף רק אם ה-updated_at שהגיע אינו ישן מהשמור.
 */
export function mergeDays(existing: BandDay[], incoming: BandDay[]): { all: BandDay[]; changed: BandDay[] } {
  const map = new Map<DayKey, BandDay>(existing.map((d) => [d.date, d]));
  const changed = new Map<DayKey, BandDay>();
  for (const d of incoming) {
    const cur = map.get(d.date);
    if (cur && stamp(d) < stamp(cur)) continue;
    if (cur && JSON.stringify(cur) === JSON.stringify(d)) continue;
    map.set(d.date, d);
    changed.set(d.date, d);
  }
  return { all: [...map.values()].sort((a, b) => (a.date < b.date ? -1 : 1)), changed: [...changed.values()] };
}

/**
 * אילו בקשות נשלחות בסנכרון (כך זה ממומש בצד הנייטיב):
 * ראשון — כל ההיסטוריה; אחר כך — since לפי הסנכרון האחרון, ובנוסף תמיד שלושת הימים האחרונים.
 */
export function syncQueries(since: string | null, today: DayKey): string[] {
  if (!since) return [''];
  return [`?since=${encodeURIComponent(since)}`, `?from=${addDays(today, -3)}&to=${today}`];
}

export interface BandData {
  band: BandDay[];
  bandMeta: BandMeta;
}

export interface NativeSync {
  result: SyncResult;
  bodies: string[];
}

/**
 * מחיל תוצאת סנכרון על הנתונים השמורים. גוף פגום נזרק בשקט.
 * 401 (unauthorized) וכישלון רשת לא מוחקים כלום: מה שכבר סונכרן נשאר.
 */
export function applySync(data: BandData, sync: NativeSync): BandData & { changed: BandDay[] } {
  let band = data.band;
  let lastPolarSync = data.bandMeta.lastPolarSync;
  const changed = new Map<DayKey, BandDay>();
  for (const body of sync.bodies) {
    let res: DaysResponse;
    try {
      res = parseDaysResponse(body);
    } catch {
      continue;
    }
    const m = mergeDays(band, res.days);
    band = m.all;
    for (const d of m.changed) changed.set(d.date, d);
    if (res.lastPolarSync && (!lastPolarSync || Date.parse(res.lastPolarSync) > Date.parse(lastPolarSync))) lastPolarSync = res.lastPolarSync;
  }
  return { band, bandMeta: { ...data.bandMeta, lastPolarSync }, changed: [...changed.values()] };
}

/* ---------- תצוגה ---------- */

export const bandOf = (band: BandDay[], day: DayKey): BandDay | undefined => band.find((d) => d.date === day);

export function fmtDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (!h) return `${m} ד'`;
  return m ? `${h} שע' ${m} ד'` : `${h} שע'`;
}

export const fmtInt = (n: number) => Math.round(n).toLocaleString('he-IL');
export const fmtKm = (m: number) => `${(m / 1000).toFixed(1)} ק"מ`;

const SPORTS: Record<string, string> = {
  running: 'ריצה',
  walking: 'הליכה',
  cycling: 'רכיבה',
  swimming: 'שחייה',
  strength_training: 'אימון כוח',
  strength: 'אימון כוח',
  yoga: 'יוגה',
  pilates: 'פילאטיס',
  hiking: 'טיול רגלי',
  dancing: 'ריקוד',
  other: 'אימון',
  other_indoor: 'אימון',
  other_outdoor: 'אימון בחוץ',
};
export const sportLabel = (s: string) => SPORTS[s.toLowerCase().replace(/[\s-]+/g, '_')] ?? s;

const RECHARGE: Record<string, string> = {
  very_poor: 'נמוכה מאוד',
  poor: 'נמוכה',
  compromised: 'חלקית',
  ok: 'סבירה',
  good: 'טובה',
  very_good: 'טובה מאוד',
};
export const rechargeLabel = (s: string) => RECHARGE[s.toLowerCase().replace(/[\s-]+/g, '_')] ?? s;

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export interface BandAverages {
  days: number;
  steps: number | null;
  sleepMin: number | null;
  /** דופק ממוצע יומי — המדד הראשי, כי דופק מנוחה חסר ברוב הימים */
  avgHr: number | null;
  restingHr: number | null;
}

/** ממוצעים בטווח תאריכים, רק מימים שיש בהם את הנתון */
export function bandAverages(band: BandDay[], from: DayKey, to: DayKey): BandAverages {
  const range = band.filter((d) => d.date >= from && d.date <= to);
  const pick = (f: (d: BandDay) => number | null | undefined) => avg(range.map(f).filter((v): v is number => v != null));
  return {
    days: range.length,
    steps: pick((d) => d.steps),
    sleepMin: pick((d) => d.sleep?.minutes),
    avgHr: pick((d) => d.hr?.avg),
    restingHr: pick((d) => d.hr?.resting),
  };
}
