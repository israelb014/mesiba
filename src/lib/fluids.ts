// נוזלים: משקאות שנרשמו ביומן האוכל נספרים ליעד המים. הכללים הועתקו כמו שהם מהריפו israelb014/70 (js/fluids.js).
import { normalizeHe } from './foods';

const norm = (list: string[]) => list.map(normalizeHe);
/** יחידות שתמיד אומרות נוזל */
const LIQUID_UNITS = norm(['מ״ל', 'ליטר', 'שוט', 'פחית', 'בקבוק']);
/* "כוס" / "ספל" משמשות גם לאורז, סלטים, דגנים, פירות וקטניות, לכן כוס נספרת רק כשהשם תואם מילת משקה. */
/** מילות משקה, כמילים שלמות (כך "נס" לא תופס "אננס" ו"חלב" לא תופס "חלבון") */
const DRINK_WORDS = norm(['מים', 'סודה', 'קפה', 'אספרסו', 'נס', 'הפוך', 'תה', 'חליטה', 'מיץ', 'שוקו', 'חלב', 'משקה', 'קולה',
  'ספרייט', 'פאנטה', 'לימונדה', 'שייק', 'מילקשייק', 'אייס', 'תרכיז']);
/** "לבן" (משקה החלב) רק כמילה ראשונה — "לחם לבן" / "אורז לבן" אינם משקאות */
const FIRST_WORD_ONLY = norm(['לבן']);
const ALCOHOL = norm(['בירה', 'יין', 'וודקה', 'ערק', 'וויסקי', 'ליקר', 'קוניאק', 'רום', 'אלכוהולי']);
const NOT_LIQUID = norm(['אבקת', 'גרגירי', 'סודה לשתייה']); // אבקה, פולים, סודה לאפייה: כתת-מחרוזת
const NOT_LIQUID_WORDS = norm(['אבקה']); // "קפה, אבקה" (אבל "מוכן מאבקה" הוא משקה מוכן)
/* מילת משקה בתוך שם של מאכל ("שוקולד חלב", "סלט … מיץ לימון") לא הופכת אותו למשקה:
   כשהשם מתחיל באחת ממילות המאכל האלה, זה לא משקה. */
const FOOD_HEADS = norm(['שוקולד', 'ריבת', 'ריבה', 'מעדן', 'גבינה', 'גבינת', 'יוגורט', 'לאבנה', 'דג', 'סלט', 'עוגה', 'עוגת',
  'עוגיות', 'עוגייה', 'דייסה', 'דייסת', 'ביצה', 'פירה', 'תפוחי', 'גלידה', 'גלידת', 'שלגון', 'קרחון', 'חטיף', 'ופל', 'ביסקוויט',
  'ממרח', 'סוכריות', 'סוכר', 'פולי', 'שקדים', 'טונה', 'נקניק', 'פודינג', 'ציר', 'רוטב', 'עמילן', 'פולנטה', 'כוסמת', 'מצה',
  'חרוסת', 'מרק', 'טפיוקה', 'פריכיות', 'צדפות', 'בשר', 'ירקות', 'ערמוני', 'סירופ', 'גזר', 'מלבין', 'תחליף', 'טבעות', 'שומן', 'מלבי', 'קלמנטינה', 'חבוש',
  'ג׳לי', 'דבש']);
// "במים" / "מחלב" ("טונה במים", "גבינה מחלב כבשים") מתארים מאכלים, לכן בלי התחיליות ב / מ.
const PREFIXES = ['', 'ו', 'ה', 'ל', 'ש', 'כ'];

// פריטי שאלון נקראים "FFQ-…": המילה הראשונה האמיתית באה אחרי התחילית.
const words = (s: string | undefined) =>
  normalizeHe(s).split(' ').filter(Boolean).filter((w, i) => !(i === 0 && w === 'ffq'));
const hasWord = (ws: string[], list: string[]) => ws.some((w) => list.some((k) => PREFIXES.some((p) => w === p + k)));

/** לפי כללים: האם מאכל (שם + יחידה) הוא משקה? */
export function drinkByRules(name: string | undefined, unit: string | undefined): boolean {
  const n = normalizeHe(name);
  const ws = words(name);
  if (hasWord(ws, ALCOHOL) || NOT_LIQUID.some((x) => n.includes(x)) || ws.some((w) => NOT_LIQUID_WORDS.includes(w))) return false;
  const u = words(unit)[0];
  if (u && LIQUID_UNITS.includes(u)) return true;
  if (FOOD_HEADS.includes(ws[0])) return false;
  if (hasWord(ws, DRINK_WORDS)) return true;
  return FIRST_WORD_ONLY.includes(ws[0]);
}

interface DrinkLike {
  name?: string;
  unit?: string;
  fluid?: boolean;
  grams?: number;
}

/** רשומה נספרת כמשקה: הבחירה הידנית "נחשב לנוזלים" קובעת, ובלעדיה הכללים */
export const isDrink = (entry: DrinkLike | null | undefined): boolean =>
  typeof entry?.fluid === 'boolean' ? entry.fluid : drinkByRules(entry?.name, entry?.unit);

/** מ"ל ממשקאות ביומן האוכל (גרם אחד = מ"ל אחד) */
export const drinksMl = (food: DrinkLike[]): number =>
  food.reduce((s, f) => s + (isDrink(f) ? Number(f.grams) || 0 : 0), 0);
