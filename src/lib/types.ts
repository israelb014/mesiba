export type Side = 'left' | 'right';
export type Site = 'belly' | 'thigh' | 'arm';
/** מפתח יום מקומי בפורמט YYYY-MM-DD */
export type DayKey = string;

export interface Injection {
  id?: number;
  at: number; // epoch ms
  doseMg: number;
  side: Side;
  site: Site;
}

export interface Weight {
  date: DayKey;
  kg: number;
}

export interface Settings {
  onboarded: boolean;
  injWeekday: number; // 0 = ראשון
  injTime: string; // HH:MM
  doseMg: number;
  site: Site;
  rotation: boolean;
  startSide: Side;
  repeatOn: boolean;
  repeatHours: number;
  weighOn: boolean;
  weighTime: string;
  weighDays: number[];
  startKg: number | null;
  goalKg: number | null;
  dosesPerPen: number;
  dosesLeft: number;
  pensAtHome: number;
  rxAlert: boolean;
  backupOn: boolean;
  backupDays: number;
  // --- שתייה ---
  waterGoalMl: number;
  bottleMl: number;
  cupMl: number;
  waterRemOn: boolean;
  waterRemEveryMin: number;
  waterRemFrom: string;
  waterRemTo: string;
  // --- אוכל ---
  mealRemOn: boolean;
  mealBreakfast: string;
  mealLunch: string;
  mealDinner: string;
  // --- סיכומים ---
  sumDailyOn: boolean;
  sumDailyTime: string;
  sumWeeklyOn: boolean;
  sumMonthlyOn: boolean;
}

export type DrinkKind = 'bottle' | 'cup' | 'free';
export interface Drink {
  id?: number;
  at: number; // epoch ms
  ml: number;
  kind: DrinkKind;
}

export type Meal = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export const MEALS: Meal[] = ['breakfast', 'lunch', 'dinner', 'snack'];
export const MEAL_LABEL: Record<Meal, string> = { breakfast: 'בוקר', lunch: 'צהריים', dinner: 'ערב', snack: 'ביניים' };

export interface FoodUnit {
  l: string;
  g: number;
}

/** מאכל במבנה אחיד: מהמאגר המובנה, מהמוצרים שלי או מ-Open Food Facts */
export interface Food {
  key: string;
  id?: string;
  name: string;
  brand?: string;
  kcal100: number;
  protein100: number;
  units: FoodUnit[];
  source: 'db' | 'custom' | 'off';
  barcode?: string | null;
  servingGrams?: number | null;
  drink?: boolean;
}

export interface FoodEntry {
  id?: number;
  date: DayKey;
  meal: Meal;
  at: number;
  name: string;
  grams: number;
  kcal: number;
  protein: number;
  amount: number;
  unit: string;
  key?: string;
  source?: string;
  /** בחירה ידנית של "נחשב לנוזלים"; בלעדיה קובעים הכללים */
  fluid?: boolean;
}

export interface CustomFood {
  id: string;
  name: string;
  barcode: string | null;
  kcal100: number;
  protein100: number;
  servingGrams: number | null;
}

/** מה שזוכרים על מאכל: הכמות האחרונה, כמה פעמים נרשם, מועדף, והגדרת המאכל להוספה בלחיצה */
export interface FoodMemo {
  amount: number;
  unit: string;
  count: number;
  last: number;
  fav?: boolean;
  fluid?: boolean;
  food: Food;
}

/** אימון אחד מהצמיד */
export interface BandWorkout {
  start: string;
  minutes: number;
  sport: string;
  kcal: number | null;
  avgHr: number | null;
  distanceM: number | null;
}

/** יום אחד של נתוני צמיד, כפי שהגיע מהשרת. כל שדה יכול להיות חסר. */
export interface BandDay {
  date: DayKey;
  updatedAt: string;
  steps: number | null;
  distanceM: number | null;
  activeKcal: number | null;
  totalKcal: number | null;
  sleep: { start: string; end: string; minutes: number; score: number | null } | null;
  recharge: { status: string; ans: number | null } | null;
  hr: { resting: number | null; avg: number | null; min: number | null; max: number | null } | null;
  workouts: BandWorkout[];
}

export interface BandMeta {
  /** מתי הצמיד סונכרן לאחרונה מול השרת (לפי השרת) */
  lastPolarSync: string | null;
}

export const FEEL_TAGS = ['מצוין', 'בחילה', 'עייפות', 'כאב ראש', 'תיאבון נמוך', 'צרבת', 'עצירות', 'סחרחורת', 'אחר'] as const;
export interface Feeling {
  id?: number;
  at: number;
  tags: string[];
  level: 1 | 2 | 3;
  note?: string;
}

export interface QuotePick {
  id: string;
  text: string;
}

export interface Meta {
  installedAt: number;
  lastBackupAt: number | null;
  lastUpdateCheck: number;
  /** תאריך זריקה אחרונה שהוזן בפתיחה הראשונה (בלי רשומת זריקה) */
  seedLastInjection: DayKey | null;
  rxAlertSent: boolean;
  /** המשפט שנבחר לכל יום: מזהה משפט לפי תאריך (עבר, היום, והימים המתוזמנים קדימה) */
  quotePlan: Record<DayKey, QuotePick>;
  /** תגים שהתקבלו: מזהה ← מתי */
  badges: Record<string, number>;
  pensFinished: number;
  barcodeScans: number;
  summaryShares: number;
}

export const DOSES = [2.5, 5, 7.5, 10, 12.5, 15];
export const WEEKDAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
export const WEEKDAYS_SHORT = ["א'", "ב'", "ג'", "ד'", "ה'", "ו'", "ש'"];
export const SIDE_LABEL: Record<Side, string> = { left: 'שמאל', right: 'ימין' };
export const SITE_LABEL: Record<Site, string> = { belly: 'בטן', thigh: 'ירך', arm: 'זרוע' };

export const DEFAULT_SETTINGS: Settings = {
  onboarded: false,
  injWeekday: 1,
  injTime: '09:00',
  doseMg: 2.5,
  site: 'belly',
  rotation: true,
  startSide: 'left',
  repeatOn: true,
  repeatHours: 3,
  weighOn: true,
  weighTime: '07:00',
  weighDays: [0, 1, 2, 3, 4, 5],
  startKg: null,
  goalKg: null,
  dosesPerPen: 4,
  dosesLeft: 4,
  pensAtHome: 0,
  rxAlert: true,
  backupOn: true,
  backupDays: 30,
  waterGoalMl: 2000,
  bottleMl: 700,
  cupMl: 200,
  waterRemOn: true,
  waterRemEveryMin: 120,
  waterRemFrom: '08:00',
  waterRemTo: '20:00',
  mealRemOn: true,
  mealBreakfast: '08:30',
  mealLunch: '13:30',
  mealDinner: '19:30',
  sumDailyOn: true,
  sumDailyTime: '21:00',
  sumWeeklyOn: true,
  sumMonthlyOn: true,
};

export function defaultMeta(now: number): Meta {
  return {
    installedAt: now,
    lastBackupAt: null,
    lastUpdateCheck: 0,
    seedLastInjection: null,
    rxAlertSent: false,
    quotePlan: {},
    badges: {},
    pensFinished: 0,
    barcodeScans: 0,
    summaryShares: 0,
  };
}
