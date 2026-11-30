import { SCHEMA_VERSION, type AppData } from './db';
import { dayKey } from './dates';
import { DEFAULT_SETTINGS, defaultMeta, type Injection, type Weight } from './types';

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

  if (!Array.isArray(raw.injections) || !Array.isArray(raw.weights) || typeof raw.settings !== 'object') {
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
    settings: { ...DEFAULT_SETTINGS, ...(raw.settings as object), onboarded: true },
    meta: { ...defaultMeta(Date.now()), ...((raw.meta as object) ?? {}) },
    injections,
    weights,
  };
}
