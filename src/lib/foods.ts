// ידע על מזון: מאגר מובנה (JSON בטעינה עצלה), חיפוש מותאם לעברית, חיפוש ברקוד.
// הועתק מהריפו israelb014/70 (js/foods.js, js/foodSheets.js) והותאם ל-TypeScript ולמבנה הנתונים כאן.
import type { CustomFood, Food, FoodMemo, FoodUnit } from './types';

interface DbFood {
  n: string;
  k: number;
  p: number;
  u?: FoodUnit[];
  a?: string[];
  d?: number;
  norm: string;
  anorm: string[];
}

let dbPromise: Promise<DbFood[]> | null = null;

/** טוען את data/foods.json פעם אחת */
export function loadFoodDb(): Promise<DbFood[]> {
  if (!dbPromise) {
    dbPromise = fetch('./data/foods.json')
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((list: Omit<DbFood, 'norm' | 'anorm'>[]) => indexDb(list))
      .catch((e) => {
        dbPromise = null; // מאפשר ניסיון נוסף
        throw e;
      });
  }
  return dbPromise;
}

export function indexDb(list: Omit<DbFood, 'norm' | 'anorm'>[]): DbFood[] {
  return list.map((f) => ({ ...f, norm: normalizeHe(f.n), anorm: (f.a || []).map(normalizeHe) }));
}

/* ---------- נרמול עברית ---------- */

const FINALS: Record<string, string> = { 'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ' };

/**
 * מסיר ניקוד וטעמים, מאחד אותיות סופיות, מסיר גרשיים, מתייחס ל"וו"/"ו" ול"יי"/"י" כשווים
 * (כתיב מלא/חסר), ומצמצם רווחים.
 */
export function normalizeHe(s: string | undefined | null): string {
  return String(s || '')
    .toLowerCase()
    .replace(/[֑-ׇ]/g, '')
    .replace(/[ךםןףץ]/g, (c) => FINALS[c])
    .replace(/["'`׳״‘’“”]/g, '')
    .replace(/[-–_,.()/]/g, ' ')
    .replace(/וו/g, 'ו')
    .replace(/יי/g, 'י')
    .replace(/\s+/g, ' ')
    .trim();
}

/* ---------- מבנה מאכל אחיד ---------- */

export function fromDb(f: DbFood): Food {
  return { key: `db:${f.n}`, name: f.n, kcal100: f.k, protein100: f.p, units: f.u || [], source: 'db', ...(f.d ? { drink: true } : {}) };
}

export function fromCustom(c: CustomFood): Food {
  return {
    key: `c:${c.id}`,
    id: c.id,
    name: c.name,
    kcal100: c.kcal100,
    protein100: c.protein100,
    units: c.servingGrams ? [{ l: 'מנה', g: c.servingGrams }] : [],
    source: 'custom',
    barcode: c.barcode,
  };
}

/* ---------- התאמה ---------- */

/** נכון כש-a ו-b נבדלים לכל היותר בהוספה, מחיקה או החלפה אחת */
function withinOneEdit(a: string, b: string): boolean {
  if (a === b) return true;
  const la = a.length, lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  let i = 0, j = 0, edits = 0;
  while (i < la && j < lb) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++edits > 1) return false;
    if (la > lb) i++;
    else if (lb > la) j++;
    else { i++; j++; }
  }
  return edits + (la - i) + (lb - j) <= 1;
}

/** איך מילת חיפוש אחת תואמת טקסט מנורמל: 2 = תת-מחרוזת, 1 = שגיאת הקלדה (מילים של 4+ אותיות), 0 = אין */
function wordMatch(text: string, word: string): number {
  if (text.includes(word)) return 2;
  if (word.length < 4) return 0;
  for (const t of text.split(' ')) {
    if (withinOneEdit(t, word)) return 1;
    for (const len of [word.length - 1, word.length, word.length + 1]) {
      if (len < t.length && len >= 3 && withinOneEdit(t.slice(0, len), word)) return 1;
    }
  }
  return 0;
}

function matchItem(q: string, words: string[], norm: string, anorm: string[]): { tier: number; fuzzy: boolean } | null {
  let viaAlias = false, fuzzy = false;
  for (const w of words) {
    const m = wordMatch(norm, w);
    if (m === 2) continue;
    const am = anorm.reduce((best, a) => Math.max(best, wordMatch(a, w)), 0);
    if (am === 2 && m < 2) { viaAlias = true; continue; }
    if (m === 1 || am === 1) { fuzzy = true; if (m !== 1) viaAlias = true; continue; }
    return null;
  }
  // דירוג: 0 שם מדויק · 1 השם מתחיל בשאילתה · 2 כינוי · 3 מכיל · 4 שגיאת הקלדה
  let tier: number;
  if (norm === q || anorm.includes(q)) tier = 0;
  else if (fuzzy) tier = 4;
  else if (norm.startsWith(q)) tier = 1;
  else if (viaAlias) tier = 2;
  else tier = 3;
  return { tier, fuzzy };
}

/**
 * חיפוש במוצרים שלי ובמאגר המובנה. כל מילה בשאילתה חייבת להופיע בשם או בכינוי.
 * מחזיר { own, db } — מדורגים: הכי נאכל → מדויק → מתחיל ב → כינוי → מכיל → שגיאת הקלדה.
 */
export function searchFoods(
  db: DbFood[],
  query: string,
  customFoods: CustomFood[],
  memory: Record<string, FoodMemo>,
  limit = 30,
): { own: Food[]; db: Food[] } {
  const q = normalizeHe(query);
  if (!q) return { own: [], db: [] };
  const words = q.split(' ');
  const rank = (cands: { food: Food; norm: string; anorm: string[] }[]) => {
    const out: { food: Food; count: number; tier: number; len: number }[] = [];
    for (const c of cands) {
      const m = matchItem(q, words, c.norm, c.anorm);
      if (m) out.push({ food: c.food, count: memory[c.food.key]?.count || 0, tier: m.tier, len: c.norm.length });
    }
    // התאמות עם שגיאת הקלדה עוזרות רק כשאין התאמה מדויקת; אחרת הן רעש
    const exact = out.filter((r) => r.tier < 4);
    const list = exact.length ? exact : out;
    list.sort((a, b) => b.count - a.count || a.tier - b.tier || a.len - b.len);
    return list.slice(0, limit).map((r) => r.food);
  };
  return {
    own: rank(customFoods.map((c) => ({ food: fromCustom(c), norm: normalizeHe(c.name), anorm: [] }))),
    db: rank(db.map((f) => ({ food: fromDb(f), norm: f.norm, anorm: f.anorm || [] }))),
  };
}

/* ---------- חיפוש לפי שם ב-Open Food Facts (ברשת) ---------- */

const OFF_SEARCH = (q: string, israel: boolean) =>
  'https://world.openfoodfacts.org/cgi/search.pl?search_terms=' + encodeURIComponent(q) +
  '&search_simple=1&action=process&json=1&page_size=20' +
  '&fields=code,product_name,product_name_he,brands,nutriments,serving_quantity' +
  (israel ? '&tagtype_0=countries&tag_contains_0=contains&tag_0=israel' : '');

type OffProduct = {
  code?: string | number;
  product_name?: string;
  product_name_he?: string;
  brands?: string;
  nutriments?: Record<string, unknown>;
  serving_quantity?: unknown;
};

function num(v: unknown): number | null {
  const n = typeof v === 'string' ? parseFloat(v) : (v as number);
  return Number.isFinite(n) ? n : null;
}

/** ממפה מוצר של OFF למבנה האחיד; null כשאין ערך קלורי שמיש */
export function fromOff(p: OffProduct): Food | null {
  const n = p.nutriments || {};
  let kcal = num(n['energy-kcal_100g']);
  if (kcal === null && num(n.energy_100g) !== null) kcal = num(n.energy_100g)! / 4.184;
  const name = (p.product_name_he || p.product_name || '').trim();
  if (kcal === null || !name) return null;
  const serving = num(p.serving_quantity) ?? 0;
  return {
    key: `off:${p.code}`,
    name,
    brand: (p.brands || '').split(',')[0].trim(),
    kcal100: Math.round(kcal),
    protein100: Math.round((num(n.proteins_100g) || 0) * 10) / 10,
    units: serving > 0 ? [{ l: 'מנה', g: serving }] : [],
    source: 'off',
    barcode: p.code ? String(p.code) : null,
    servingGrams: serving > 0 ? serving : null,
  };
}

/** חיפוש ב-Open Food Facts לפי שם (ישראל קודם; פחות מ-5 תוצאות — גם בעולם). זורק בשגיאת רשת. */
export async function searchOff(query: string, signal?: AbortSignal): Promise<Food[]> {
  const get = async (israel: boolean) => {
    const res = await fetch(OFF_SEARCH(query, israel), { signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    return ((json.products || []) as OffProduct[]).map(fromOff).filter((f): f is Food => !!f);
  };
  let list = await get(true);
  if (list.length < 5) {
    const seen = new Set(list.map((f) => f.key));
    list = list.concat((await get(false)).filter((f) => !seen.has(f.key)));
  }
  return list;
}

/** תוצאת OFF שנבחרה נשמרת כמוצר שלי (או מוצר קיים עם אותו ברקוד) */
export function offToCustom(f: Food): Omit<CustomFood, 'id'> {
  return {
    name: f.brand && !f.name.includes(f.brand) ? `${f.name} · ${f.brand}` : f.name,
    barcode: f.barcode ?? null,
    kcal100: f.kcal100,
    protein100: f.protein100,
    servingGrams: f.servingGrams ?? null,
  };
}

/* ---------- חיפוש ברקוד ---------- */

const OFF_URL = (code: string) =>
  `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json` +
  '?fields=product_name,product_name_he,brands,nutriments,serving_size,serving_quantity';

export type BarcodeReason = 'notfound' | 'incomplete' | 'network';
export interface PartialProduct {
  barcode: string;
  name?: string;
  kcal100?: number | null;
  protein100?: number | null;
  servingGrams?: number | null;
}
export type BarcodeResult =
  | { own: CustomFood }
  | { found: Omit<CustomFood, 'id'> }
  | { partial: PartialProduct; reason: BarcodeReason };

/**
 * חיפוש ברקוד: קודם במוצרים שלי, אחר כך ב-Open Food Facts.
 * { own } — מוצר שמור · { found } — מוצר מלא מהרשת (הקורא שומר אותו) · { partial, reason } — לא נמצא / חסר
 */
export async function lookupBarcode(code: string, customFoods: CustomFood[]): Promise<BarcodeResult> {
  const own = customFoods.find((c) => c.barcode && c.barcode === code);
  if (own) return { own };

  let json: { product?: OffProduct; status?: number } | undefined;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 10000);
    const res = await fetch(OFF_URL(code), { signal: ctrl.signal });
    clearTimeout(timer);
    if (res.status === 404) return { partial: { barcode: code }, reason: 'notfound' };
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    json = await res.json();
  } catch {
    return { partial: { barcode: code }, reason: 'network' };
  }

  const p = json?.product;
  if (!p || json?.status === 0) return { partial: { barcode: code }, reason: 'notfound' };
  const n = p.nutriments || {};
  let kcal = num(n['energy-kcal_100g']);
  if (kcal === null && num(n.energy_100g) !== null) kcal = num(n.energy_100g)! / 4.184; // kJ → kcal
  const protein = num(n.proteins_100g);
  const baseName = (p.product_name_he || p.product_name || '').trim();
  const brand = (p.brands || '').split(',')[0].trim();
  const name = baseName && brand && !baseName.includes(brand) ? `${baseName} · ${brand}` : baseName;
  const serving = num(p.serving_quantity) ?? 0;
  const info: PartialProduct = {
    barcode: code,
    name,
    kcal100: kcal !== null ? Math.round(kcal) : null,
    protein100: protein !== null ? Math.round(protein * 10) / 10 : null,
    servingGrams: serving > 0 ? serving : null,
  };
  if (!info.name || info.kcal100 == null || info.protein100 == null) {
    return { partial: info, reason: 'incomplete' };
  }
  return { found: { name: info.name, barcode: code, kcal100: info.kcal100, protein100: info.protein100, servingGrams: info.servingGrams ?? null } };
}

export const LOOKUP_MESSAGES: Record<BarcodeReason, string> = {
  network: 'אין חיבור לאינטרנט או שמאגר Open Food Facts לא זמין כרגע. אפשר להזין את פרטי המוצר ידנית.',
  notfound: 'המוצר לא נמצא במאגר. הזיני את הפרטים מהאריזה — בפעם הבאה הוא יזוהה גם בלי אינטרנט.',
  incomplete: 'במאגר חסרים ערכים למוצר הזה. השלימי את החסר מהאריזה.',
};

const round1 = (v: number) => Math.round(v * 10) / 10;

/** קלוריות / חלבון לכמות נתונה בגרמים */
export function calcFood(food: Pick<Food, 'kcal100' | 'protein100'>, grams: number): { kcal: number; protein: number } {
  return {
    kcal: Math.round((grams * (food.kcal100 || 0)) / 100),
    protein: round1((grams * (food.protein100 || 0)) / 100),
  };
}

/** היחידות להצגה בגיליון הכמות: גרם תמיד ראשון */
export function unitsOf(food: Food): FoodUnit[] {
  return [{ l: 'גרם', g: 1 }, ...(food.units || [])];
}
