import { openDB, type IDBPDatabase, type IDBPTransaction } from 'idb';
import {
  DEFAULT_SETTINGS,
  defaultMeta,
  type BandDay,
  type BandMeta,
  type CustomFood,
  type Drink,
  type Feeling,
  type FoodEntry,
  type FoodMemo,
  type Injection,
  type Meta,
  type Settings,
  type Weight,
} from './types';

export const SCHEMA_VERSION = 3;
const DB_NAME = 'mesiba';

type Tx = IDBPTransaction<unknown, string[], 'versionchange'>;

/** מיגרציות לפי מספר סכימה. כל מפתח N מעלה את המסד מגרסה N-1 לגרסה N. */
export const MIGRATIONS: Record<number, (db: IDBPDatabase, tx: Tx) => void> = {
  1: (db) => {
    const inj = db.createObjectStore('injections', { keyPath: 'id', autoIncrement: true });
    inj.createIndex('at', 'at');
    db.createObjectStore('weights', { keyPath: 'date' });
    db.createObjectStore('kv');
  },
  // 1.1.0: שתייה, יומן אוכל והרגשה. הנתונים הקיימים לא משתנים.
  2: (db) => {
    db.createObjectStore('drinks', { keyPath: 'id', autoIncrement: true }).createIndex('at', 'at');
    db.createObjectStore('foods', { keyPath: 'id', autoIncrement: true }).createIndex('date', 'date');
    db.createObjectStore('feelings', { keyPath: 'id', autoIncrement: true }).createIndex('at', 'at');
  },
  // 1.2.0: נתוני הצמיד, יום בשורה
  3: (db) => {
    db.createObjectStore('band', { keyPath: 'date' });
  },
};

let dbp: Promise<IDBPDatabase> | null = null;

export function openAt(version: number, name = DB_NAME): Promise<IDBPDatabase> {
  return openDB(name, version, {
    upgrade(database, oldVersion, newVersion, tx) {
      for (let v = oldVersion + 1; v <= (newVersion ?? version); v++) {
        MIGRATIONS[v]?.(database, tx as unknown as Tx);
      }
    },
  });
}

function db(): Promise<IDBPDatabase> {
  if (!dbp) dbp = openAt(SCHEMA_VERSION);
  return dbp;
}

/** לבדיקות: סוגר את החיבור כדי שאפשר יהיה לפתוח מחדש */
export async function closeDb(): Promise<void> {
  if (dbp) (await dbp).close();
  dbp = null;
}

export interface AppData {
  settings: Settings;
  meta: Meta;
  injections: Injection[];
  weights: Weight[];
  drinks: Drink[];
  foods: FoodEntry[];
  feelings: Feeling[];
  customFoods: CustomFood[];
  foodMemory: Record<string, FoodMemo>;
  band: BandDay[];
  bandMeta: BandMeta;
}

export async function loadAll(): Promise<AppData> {
  const d = await db();
  const [settings, meta, injections, weights, drinks, foods, feelings, customFoods, foodMemory, band, bandMeta] = await Promise.all([
    d.get('kv', 'settings') as Promise<Partial<Settings> | undefined>,
    d.get('kv', 'meta') as Promise<Partial<Meta> | undefined>,
    d.getAll('injections') as Promise<Injection[]>,
    d.getAll('weights') as Promise<Weight[]>,
    d.getAll('drinks') as Promise<Drink[]>,
    d.getAll('foods') as Promise<FoodEntry[]>,
    d.getAll('feelings') as Promise<Feeling[]>,
    d.get('kv', 'customFoods') as Promise<CustomFood[] | undefined>,
    d.get('kv', 'foodMemory') as Promise<Record<string, FoodMemo> | undefined>,
    d.getAll('band') as Promise<BandDay[]>,
    d.get('kv', 'bandMeta') as Promise<BandMeta | undefined>,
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
    drinks: drinks.sort((a, b) => a.at - b.at),
    foods: foods.sort((a, b) => a.at - b.at),
    feelings: feelings.sort((a, b) => b.at - a.at),
    customFoods: customFoods ?? [],
    foodMemory: foodMemory ?? {},
    band: band.sort((a, b) => (a.date < b.date ? -1 : 1)),
    bandMeta: { lastPolarSync: null, ...bandMeta },
  };
}

export async function saveSettings(s: Settings): Promise<void> {
  await (await db()).put('kv', s, 'settings');
}

export async function saveMeta(m: Meta): Promise<void> {
  await (await db()).put('kv', m, 'meta');
}

/** מעדכן שדות ב-meta מעל מה ששמור כרגע במסד (ולא מעל עותק שאולי התיישן בינתיים) */
export async function patchMeta(patch: Partial<Meta>): Promise<void> {
  const d = await db();
  const tx = d.transaction('kv', 'readwrite');
  const cur = ((await tx.store.get('meta')) as Partial<Meta> | undefined) ?? {};
  await tx.store.put({ ...defaultMeta(Date.now()), ...cur, ...patch }, 'meta');
  await tx.done;
}

export async function saveKv(key: 'customFoods' | 'foodMemory' | 'bandMeta', value: unknown): Promise<void> {
  await (await db()).put('kv', value, key);
}

type RowStore = 'injections' | 'drinks' | 'foods' | 'feelings';

export async function putRow(store: RowStore, row: { id?: number }): Promise<void> {
  const rec = { ...row };
  if (rec.id == null) delete rec.id;
  await (await db()).put(store, rec);
}

export async function deleteRow(store: RowStore, id: number): Promise<void> {
  await (await db()).delete(store, id);
}

export const putInjection = (i: Injection) => putRow('injections', i);
export const deleteInjection = (id: number) => deleteRow('injections', id);

export async function putWeight(w: Weight): Promise<void> {
  await (await db()).put('weights', w);
}

export async function deleteWeight(date: string): Promise<void> {
  await (await db()).delete('weights', date);
}

export async function putBandDays(days: BandDay[]): Promise<void> {
  if (!days.length) return;
  const tx = (await db()).transaction('band', 'readwrite');
  for (const d of days) await tx.store.put(d);
  await tx.done;
}

export async function replaceAll(data: AppData): Promise<void> {
  const d = await db();
  const stores = ['injections', 'weights', 'drinks', 'foods', 'feelings', 'band', 'kv'];
  const tx = d.transaction(stores, 'readwrite');
  for (const s of stores) if (s !== 'kv') await tx.objectStore(s).clear();
  const strip = <T extends { id?: number }>(r: T) => {
    const c = { ...r };
    delete c.id;
    return c;
  };
  for (const i of data.injections) await tx.objectStore('injections').put(strip(i));
  for (const w of data.weights) await tx.objectStore('weights').put(w);
  for (const x of data.drinks) await tx.objectStore('drinks').put(strip(x));
  for (const x of data.foods) await tx.objectStore('foods').put(strip(x));
  for (const x of data.feelings) await tx.objectStore('feelings').put(strip(x));
  await tx.objectStore('kv').put(data.settings, 'settings');
  await tx.objectStore('kv').put(data.meta, 'meta');
  await tx.objectStore('kv').put(data.customFoods, 'customFoods');
  await tx.objectStore('kv').put(data.foodMemory, 'foodMemory');
  for (const x of data.band) await tx.objectStore('band').put(x);
  await tx.objectStore('kv').put(data.bandMeta, 'bandMeta');
  await tx.done;
}
