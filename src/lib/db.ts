import { openDB, type IDBPDatabase, type IDBPTransaction } from 'idb';
import {
  DEFAULT_SETTINGS,
  defaultMeta,
  type Injection,
  type Meta,
  type Settings,
  type Weight,
} from './types';

export const SCHEMA_VERSION = 1;
const DB_NAME = 'mesiba';

type Tx = IDBPTransaction<unknown, string[], 'versionchange'>;

/** מיגרציות לפי מספר סכימה. כל מפתח N מעלה את המסד מגרסה N-1 לגרסה N. */
const MIGRATIONS: Record<number, (db: IDBPDatabase, tx: Tx) => void> = {
  1: (db) => {
    const inj = db.createObjectStore('injections', { keyPath: 'id', autoIncrement: true });
    inj.createIndex('at', 'at');
    db.createObjectStore('weights', { keyPath: 'date' });
    db.createObjectStore('kv');
  },
};

let dbp: Promise<IDBPDatabase> | null = null;

function db(): Promise<IDBPDatabase> {
  if (!dbp) {
    dbp = openDB(DB_NAME, SCHEMA_VERSION, {
      upgrade(database, oldVersion, newVersion, tx) {
        for (let v = oldVersion + 1; v <= (newVersion ?? SCHEMA_VERSION); v++) {
          MIGRATIONS[v]?.(database, tx as unknown as Tx);
        }
      },
    });
  }
  return dbp;
}

export interface AppData {
  settings: Settings;
  meta: Meta;
  injections: Injection[];
  weights: Weight[];
}

export async function loadAll(): Promise<AppData> {
  const d = await db();
  const [settings, meta, injections, weights] = await Promise.all([
    d.get('kv', 'settings') as Promise<Partial<Settings> | undefined>,
    d.get('kv', 'meta') as Promise<Partial<Meta> | undefined>,
    d.getAll('injections') as Promise<Injection[]>,
    d.getAll('weights') as Promise<Weight[]>,
  ]);
  let m = meta;
  if (!m) {
    m = defaultMeta(Date.now());
    await d.put('kv', m, 'meta');
  }
  return {
    settings: { ...DEFAULT_SETTINGS, ...settings },
    meta: { ...defaultMeta(Date.now()), ...m },
    injections: injections.sort((a, b) => b.at - a.at),
    weights: weights.sort((a, b) => (a.date < b.date ? -1 : 1)),
  };
}

export async function saveSettings(s: Settings): Promise<void> {
  await (await db()).put('kv', s, 'settings');
}

export async function saveMeta(m: Meta): Promise<void> {
  await (await db()).put('kv', m, 'meta');
}

export async function putInjection(i: Injection): Promise<void> {
  const rec = { ...i };
  if (rec.id == null) delete rec.id;
  await (await db()).put('injections', rec);
}

export async function deleteInjection(id: number): Promise<void> {
  await (await db()).delete('injections', id);
}

export async function putWeight(w: Weight): Promise<void> {
  await (await db()).put('weights', w);
}

export async function deleteWeight(date: string): Promise<void> {
  await (await db()).delete('weights', date);
}

export async function replaceAll(data: AppData): Promise<void> {
  const d = await db();
  const tx = d.transaction(['injections', 'weights', 'kv'], 'readwrite');
  await tx.objectStore('injections').clear();
  await tx.objectStore('weights').clear();
  for (const i of data.injections) await tx.objectStore('injections').put(i);
  for (const w of data.weights) await tx.objectStore('weights').put(w);
  await tx.objectStore('kv').put(data.settings, 'settings');
  await tx.objectStore('kv').put(data.meta, 'meta');
  await tx.done;
}
