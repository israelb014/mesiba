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
}

export interface Meta {
  installedAt: number;
  lastBackupAt: number | null;
  lastUpdateCheck: number;
  /** תאריך זריקה אחרונה שהוזן בפתיחה הראשונה (בלי רשומת זריקה) */
  seedLastInjection: DayKey | null;
  rxAlertSent: boolean;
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
};

export function defaultMeta(now: number): Meta {
  return {
    installedAt: now,
    lastBackupAt: null,
    lastUpdateCheck: 0,
    seedLastInjection: null,
    rxAlertSent: false,
  };
}
