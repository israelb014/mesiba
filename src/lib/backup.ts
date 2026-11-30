import { SCHEMA_VERSION, type AppData } from './db';
import { dayKey } from './dates';
import { DEFAULT_SETTINGS, defaultMeta, type Injection, type Settings, type Weight } from './types';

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
  };
  return JSON.stringify(file, null, 2);
}

/** מיגרציות לקובצי גיבוי ישנים, לפי מספר הסכימה שממנה מעלים */
const BACKUP_MIGRATIONS: Record<number, (f: Record<string, unknown>) => void> = {};

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

const NULLABLE_NUMBERS = new Set(['startKg', 'goalKg']);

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
  if (!/^\d{2}:\d{2}$/.test(s.injTime)) s.injTime = DEFAULT_SETTINGS.injTime;
  if (!/^\d{2}:\d{2}$/.test(s.weighTime)) s.weighTime = DEFAULT_SETTINGS.weighTime;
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
  return {
    settings: cleanSettings(raw.settings as Record<string, unknown>),
    meta: cleanMeta((raw.meta ?? {}) as Record<string, unknown>),
    injections,
    weights,
  };
}
