import { SCHEMA_VERSION, type AppData } from './db';
import { parseDay } from './band';
import { dayKey } from './dates';
import {
  DEFAULT_SETTINGS,
  MEALS,
  defaultMeta,
  type BandDay,
  type CustomFood,
  type Drink,
  type Feeling,
  type Food,
  type FoodEntry,
  type FoodMemo,
  type Injection,
  type Meal,
  type QuotePick,
  type Settings,
  type Weight,
} from './types';

export interface BackupFile extends AppData {
  app: 'mesiba';
  schema: number;
  exportedAt: string;
}

export function backupFileName(now: Date): string {
  return `mesiba-backup-${dayKey(now)}.json`;
}

export function buildBackup(data: AppData, now: Date): string {
  const file: BackupFile = {
    app: 'mesiba',
    schema: SCHEMA_VERSION,
    exportedAt: now.toISOString(),
    settings: data.settings,
    meta: data.meta,
    injections: data.injections,
    weights: data.weights,
    drinks: data.drinks,
    foods: data.foods,
    feelings: data.feelings,
    customFoods: data.customFoods,
    foodMemory: data.foodMemory,
    // נתוני הצמיד נכללים; האסימון וכתובת השרת לא נמצאים כאן בכלל (הם שמורים מוצפנים בצד הנייטיב)
    band: data.band,
    bandMeta: data.bandMeta,
  };
  return JSON.stringify(file, null, 2);
}

/** מיגרציות לקובצי גיבוי ישנים, לפי מספר הסכימה שממנה מעלים */
const BACKUP_MIGRATIONS: Record<number, (f: Record<string, unknown>) => void> = {
  // 1 → 2 (גרסה 1.1.0): בקובץ ישן אין שתייה, אוכל והרגשה — מתחילים ריקים
  1: (f) => {
    f.drinks = [];
    f.foods = [];
    f.feelings = [];
    f.customFoods = [];
    f.foodMemory = {};
  },
  // 2 → 3 (גרסה 1.2.0): בקובץ ישן אין נתוני צמיד
  2: (f) => {
    f.band = [];
    f.bandMeta = { lastPolarSync: null };
  },
};

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const bad = (): never => {
  throw new Error('קובץ הגיבוי פגום');
};

const NULLABLE_NUMBERS = new Set(['startKg', 'goalKg']);

function cleanFood(raw: unknown): Food | null {
  if (!isObj(raw) || !isStr(raw.key) || !isStr(raw.name) || !isNum(raw.kcal100) || !isNum(raw.protein100)) return null;
  const units = Array.isArray(raw.units)
    ? raw.units.filter((u): u is { l: string; g: number } => isObj(u) && isStr(u.l) && isNum(u.g) && u.g > 0).map((u) => ({ l: u.l, g: u.g }))
    : [];
  const source = raw.source === 'custom' || raw.source === 'off' ? raw.source : 'db';
  const f: Food = { key: raw.key, name: raw.name, kcal100: raw.kcal100, protein100: raw.protein100, units, source };
  if (isStr(raw.id)) f.id = raw.id;
  if (isStr(raw.barcode)) f.barcode = raw.barcode;
  if (raw.drink === true) f.drink = true;
  return f;
}

/** לוקח מהגיבוי רק הגדרות מוכרות מהסוג הנכון; כל השאר נשאר בברירת המחדל */
function cleanSettings(raw: Record<string, unknown>): Settings {
  const out: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const [k, def] of Object.entries(DEFAULT_SETTINGS)) {
    const v = raw[k];
    if (NULLABLE_NUMBERS.has(k)) {
      if (v === null || isNum(v)) out[k] = v;
    } else if (Array.isArray(def)) {
      if (Array.isArray(v) && v.every((x) => Number.isInteger(x) && x >= 0 && x <= 6)) out[k] = v;
    } else if (typeof v === typeof def && (typeof v !== 'number' || isNum(v))) {
      out[k] = v;
    }
  }
  const s = out as unknown as Settings;
  if (s.startSide !== 'left' && s.startSide !== 'right') s.startSide = DEFAULT_SETTINGS.startSide;
  if (!['belly', 'thigh', 'arm'].includes(s.site)) s.site = DEFAULT_SETTINGS.site;
  // כל שדה שעה חייב להיות HH:MM תקין
  for (const [k, def] of Object.entries(DEFAULT_SETTINGS)) {
    if (typeof def === 'string' && /^\d{2}:\d{2}$/.test(def) && !/^([01]\d|2[0-3]):[0-5]\d$/.test(out[k] as string)) out[k] = def;
  }
  const clampNum = (k: 'waterGoalMl' | 'bottleMl' | 'cupMl' | 'waterRemEveryMin', min: number, max: number) => {
    if (!(s[k] >= min && s[k] <= max)) s[k] = DEFAULT_SETTINGS[k];
  };
  clampNum('waterGoalMl', 500, 6000);
  clampNum('bottleMl', 50, 3000);
  clampNum('cupMl', 50, 1000);
  clampNum('waterRemEveryMin', 30, 480);
  if (!(s.injWeekday >= 0 && s.injWeekday <= 6)) s.injWeekday = DEFAULT_SETTINGS.injWeekday;
  s.onboarded = true;
  return s;
}

function cleanMeta(raw: Record<string, unknown>) {
  const m = defaultMeta(Date.now());
  if (isNum(raw.installedAt)) m.installedAt = raw.installedAt;
  if (isNum(raw.lastBackupAt)) m.lastBackupAt = raw.lastBackupAt;
  if (typeof raw.seedLastInjection === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.seedLastInjection)) {
    m.seedLastInjection = raw.seedLastInjection;
  }
  if (typeof raw.rxAlertSent === 'boolean') m.rxAlertSent = raw.rxAlertSent;
  for (const k of ['pensFinished', 'barcodeScans', 'summaryShares'] as const) {
    const v = raw[k];
    if (isNum(v) && v >= 0) m[k] = Math.floor(v);
  }
  if (isObj(raw.badges)) {
    for (const [id, at] of Object.entries(raw.badges)) if (isNum(at)) m.badges[id] = at;
  }
  if (isObj(raw.quotePlan)) {
    for (const [k, p] of Object.entries(raw.quotePlan)) {
      const q = p as Partial<QuotePick> | null;
      if (DAY_RE.test(k) && q && typeof q.id === 'string' && typeof q.text === 'string') m.quotePlan[k] = { id: q.id, text: q.text };
    }
  }
  return m;
}

/** מאמת קובץ גיבוי ומחזיר נתונים תקינים, או זורק שגיאה עם הודעה בעברית */
export function parseBackup(text: string): AppData {
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('הקובץ אינו קובץ גיבוי תקין');
  }
  if (!raw || typeof raw !== 'object' || raw.app !== 'mesiba' || !isNum(raw.schema)) {
    throw new Error('הקובץ אינו קובץ גיבוי של האפליקציה');
  }
  if (raw.schema > SCHEMA_VERSION) {
    throw new Error('הגיבוי נוצר בגרסה חדשה יותר — צריך לעדכן את האפליקציה');
  }
  for (let v = raw.schema as number; v < SCHEMA_VERSION; v++) BACKUP_MIGRATIONS[v]?.(raw);

  if (!Array.isArray(raw.injections) || !Array.isArray(raw.weights) || typeof raw.settings !== 'object' || !raw.settings) {
    throw new Error('קובץ הגיבוי פגום');
  }
  const injections: Injection[] = [];
  for (const i of raw.injections as Record<string, unknown>[]) {
    if (!i || !isNum(i.at) || !isNum(i.doseMg) || (i.side !== 'left' && i.side !== 'right')) {
      throw new Error('קובץ הגיבוי פגום');
    }
    const site = i.site === 'thigh' || i.site === 'arm' ? i.site : 'belly';
    injections.push({ at: i.at, doseMg: i.doseMg, side: i.side, site });
  }
  const weights: Weight[] = [];
  for (const w of raw.weights as Record<string, unknown>[]) {
    if (!w || typeof w.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(w.date) || !isNum(w.kg)) {
      throw new Error('קובץ הגיבוי פגום');
    }
    weights.push({ date: w.date, kg: w.kg });
  }
  const drinks: Drink[] = [];
  for (const d of (Array.isArray(raw.drinks) ? raw.drinks : bad()) as unknown[]) {
    if (!isObj(d) || !isNum(d.at) || !isNum(d.ml) || d.ml <= 0) bad();
    const x = d as Record<string, unknown>;
    drinks.push({ at: x.at as number, ml: x.ml as number, kind: x.kind === 'bottle' || x.kind === 'cup' ? x.kind : 'free' });
  }
  const foods: FoodEntry[] = [];
  for (const f of (Array.isArray(raw.foods) ? raw.foods : bad()) as unknown[]) {
    if (!isObj(f) || !isStr(f.date) || !DAY_RE.test(f.date) || !isStr(f.name) || !isNum(f.at) || !isNum(f.grams) || !isNum(f.kcal) || !isNum(f.protein)) bad();
    const x = f as Record<string, unknown>;
    const e: FoodEntry = {
      date: x.date as string,
      meal: MEALS.includes(x.meal as Meal) ? (x.meal as Meal) : 'snack',
      at: x.at as number,
      name: x.name as string,
      grams: x.grams as number,
      kcal: x.kcal as number,
      protein: x.protein as number,
      amount: isNum(x.amount) ? x.amount : (x.grams as number),
      unit: isStr(x.unit) ? x.unit : 'גרם',
    };
    if (isStr(x.key)) e.key = x.key;
    if (isStr(x.source)) e.source = x.source;
    if (typeof x.fluid === 'boolean') e.fluid = x.fluid;
    foods.push(e);
  }
  const feelings: Feeling[] = [];
  for (const f of (Array.isArray(raw.feelings) ? raw.feelings : bad()) as unknown[]) {
    if (!isObj(f) || !isNum(f.at) || !Array.isArray(f.tags) || !f.tags.every(isStr)) bad();
    const x = f as Record<string, unknown>;
    const e: Feeling = { at: x.at as number, tags: x.tags as string[], level: x.level === 1 || x.level === 3 ? x.level : 2 };
    if (isStr(x.note) && x.note) e.note = x.note.slice(0, 500);
    feelings.push(e);
  }
  const customFoods: CustomFood[] = [];
  for (const c of (Array.isArray(raw.customFoods) ? raw.customFoods : bad()) as unknown[]) {
    if (!isObj(c) || !isStr(c.id) || !isStr(c.name) || !isNum(c.kcal100) || !isNum(c.protein100)) bad();
    const x = c as Record<string, unknown>;
    customFoods.push({
      id: x.id as string,
      name: x.name as string,
      barcode: isStr(x.barcode) ? x.barcode : null,
      kcal100: x.kcal100 as number,
      protein100: x.protein100 as number,
      servingGrams: isNum(x.servingGrams) && x.servingGrams > 0 ? x.servingGrams : null,
    });
  }
  const foodMemory: Record<string, FoodMemo> = {};
  if (!isObj(raw.foodMemory)) bad();
  for (const [key, v] of Object.entries(raw.foodMemory as Record<string, unknown>)) {
    if (!isObj(v)) continue;
    const food = cleanFood(v.food);
    if (!food || !isNum(v.amount) || !isStr(v.unit)) continue;
    const m: FoodMemo = { amount: v.amount, unit: v.unit, count: isNum(v.count) ? v.count : 1, last: isNum(v.last) ? v.last : 0, food };
    if (v.fav === true) m.fav = true;
    if (typeof v.fluid === 'boolean') m.fluid = v.fluid;
    foodMemory[key] = m;
  }
  // נתוני הצמיד שמורים בגיבוי במבנה הפנימי; ממירים חזרה למבנה השרת ומנתחים באותו מנתח
  const band: BandDay[] = [];
  for (const d of (Array.isArray(raw.band) ? raw.band : bad()) as unknown[]) {
    if (!isObj(d)) bad();
    const x = d as Record<string, unknown>;
    const day = parseDay({
      ...x,
      updated_at: x.updatedAt,
      distance_m: x.distanceM,
      active_kcal: x.activeKcal,
      total_kcal: x.totalKcal,
      workouts: Array.isArray(x.workouts)
        ? x.workouts.map((w) => (isObj(w) ? { ...w, avg_hr: w.avgHr, distance_m: w.distanceM } : w))
        : [],
    });
    if (!day) bad();
    band.push(day as BandDay);
  }
  band.sort((a, b) => (a.date < b.date ? -1 : 1));
  const bm = isObj(raw.bandMeta) ? raw.bandMeta : {};
  const lastPolarSync = isStr(bm.lastPolarSync) && Number.isFinite(Date.parse(bm.lastPolarSync)) ? bm.lastPolarSync : null;
  return {
    settings: cleanSettings(raw.settings as Record<string, unknown>),
    meta: cleanMeta((raw.meta ?? {}) as Record<string, unknown>),
    band,
    bandMeta: { lastPolarSync },
    injections,
    weights,
    drinks,
    foods,
    feelings,
    customFoods,
    foodMemory,
  };
}
