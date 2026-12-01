import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { backupFileName, buildBackup, parseBackup } from './lib/backup';
import { badgeStats, earnedIds } from './lib/badges';
import { applySync, type BandStatus, type SyncResult } from './lib/band';
import { addDays, dayKey } from './lib/dates';
import * as db from './lib/db';
import type { AppData } from './lib/db';
import { calcFood } from './lib/foods';
import { consumeDose, countdown, isNewRecord, lastInjectionDay, suggestedSide } from './lib/logic';
import { bandDisconnect, bandStatus, bandSync, drainPendingDrinks, onBandChanged, onPendingWater, saveFile, syncNativeState } from './lib/native';
import { reschedule, sendRxAlert } from './lib/notifications';
import { planQuotes, samePlan } from './lib/quotes';
import { blockedWindows, restDays } from './lib/shabbat';
import {
  SIDE_LABEL,
  type CustomFood,
  type DayKey,
  type Drink,
  type DrinkKind,
  type Feeling,
  type Food,
  type FoodEntry,
  type Injection,
  type Meal,
  type Meta,
  type Settings,
  type Weight,
} from './lib/types';
import { lastDrinkAt, waterOfDay } from './lib/water';

const DAY = 86400000;

export interface NewFood {
  food: Food;
  date: DayKey;
  meal: Meal;
  amount: number;
  unit: string;
  grams: number;
  name?: string;
  /** undefined = לפי הכללים */
  fluid?: boolean;
  source?: string;
}

interface Actions {
  updateSettings(patch: Partial<Settings>): Promise<void>;
  updateMeta(patch: Partial<Meta>): Promise<void>;
  saveInjection(i: Injection): Promise<void>;
  removeInjection(id: number): Promise<void>;
  /** מחזיר true אם זה שיא משקל חדש */
  saveWeight(w: Weight, replaceDate?: DayKey): Promise<boolean>;
  removeWeight(date: DayKey): Promise<void>;
  finishOnboarding(o: { startKg: number | null; weekday: number; lastInjection: DayKey | null }): Promise<void>;
  /** מחזיר false אם המשתמשת ביטלה את חלון השמירה */
  backupNow(): Promise<boolean>;
  restore(text: string): Promise<void>;
  resync(): void;
  addDrink(ml: number, kind: DrinkKind): Promise<void>;
  removeDrink(id: number): Promise<void>;
  addFood(n: NewFood): Promise<void>;
  removeFood(id: number): Promise<void>;
  toggleFav(key: string): Promise<void>;
  saveCustomFood(c: Omit<CustomFood, 'id'> & { id?: string }): Promise<CustomFood>;
  saveFeeling(f: Feeling): Promise<void>;
  removeFeeling(id: number): Promise<void>;
  countMeta(key: 'barcodeScans' | 'summaryShares'): Promise<void>;
  clearNewBadges(): void;
  /** סנכרון מול שרת הצמיד. שקט בכישלון; מחזיר מה קרה. */
  syncBand(): Promise<SyncResult>;
  disconnectBand(): Promise<void>;
}

interface Store {
  data: AppData;
  /** ימי מנוחה (שבת/חג) בטווח הנתונים, לחישוב רצפים */
  rest: Set<DayKey>;
  /** תגים שהתקבלו עכשיו ועוד לא הוצגו */
  newBadges: string[];
  /** מצב החיבור לצמיד (מהצד הנייטיב) */
  band: BandStatus;
  actions: Actions;
}

const Ctx = createContext<Store | null>(null);

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('store missing');
  return s;
}

function restFor(d: AppData, now: Date): Set<DayKey> {
  let first = d.meta.installedAt;
  for (const w of d.weights) first = Math.min(first, new Date(w.date).getTime());
  for (const i of d.injections) first = Math.min(first, i.at);
  const from = new Date(Math.max(first, now.getTime() - 800 * DAY));
  from.setHours(0, 0, 0, 0);
  const to = new Date(now);
  to.setHours(0, 0, 0, 0);
  to.setDate(to.getDate() + 30);
  return restDays(from, to);
}

function nativeState(d: AppData, now: Date) {
  const s = d.settings;
  const today = dayKey(now);
  const last = lastInjectionDay(d.injections, d.meta.seedLastInjection);
  const cd = countdown(last, s.injWeekday, today);
  const until = new Date(now.getTime() + 60 * DAY);
  return {
    v: 1 as const,
    day: today,
    waterMl: Math.round(waterOfDay(d, today)),
    lastDrinkAt: lastDrinkAt(d),
    goalMl: s.waterGoalMl,
    bottleMl: s.bottleMl,
    cupMl: s.cupMl,
    rem: { on: s.waterRemOn, everyMin: s.waterRemEveryMin, from: s.waterRemFrom, to: s.waterRemTo },
    blocked: blockedWindows(now, until).map((w) => [w.start.getTime(), w.end.getTime()] as [number, number]),
    blockedUntil: until.getTime(),
    inj: { next: cd.next, last, side: SIDE_LABEL[suggestedSide(d.injections, s)], dose: `${s.doseMg} מ"ג` },
  };
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData | null>(null);
  const [rest, setRest] = useState<Set<DayKey>>(new Set());
  const [newBadges, setNewBadges] = useState<string[]>([]);
  const [band, setBand] = useState<BandStatus>({ state: 'none', host: null, lastSyncAt: null });
  const bandBusy = useRef<Promise<SyncResult> | null>(null);
  const lastBandTry = useRef(Date.now());
  const ref = useRef<AppData | null>(null);
  const busy = useRef<Promise<unknown>>(Promise.resolve());

  const refreshNow = useCallback(async (clearDelivered = false) => {
    console.log('[diag] refresh start');
    // שתייה שנרשמה מהתראה או מהווידג'ט נכנסת למסד
    const pending = await drainPendingDrinks();
    for (const p of pending) await db.putRow('drinks', { at: p.at, ml: p.ml, kind: p.kind } as Drink);

    let d = await db.loadAll();
    const now = new Date();
    const today = dayKey(now);
    const r = restFor(d, now);

    if (d.settings.onboarded) {
      let meta = d.meta;
      const plan = planQuotes(d, today, r);
      if (!samePlan(plan, meta.quotePlan)) meta = { ...meta, quotePlan: plan };
      const fresh = earnedIds(badgeStats({ ...d, meta }, today, r)).filter((id) => !(id in meta.badges));
      if (fresh.length) {
        const badges = { ...meta.badges };
        for (const id of fresh) badges[id] = now.getTime();
        meta = { ...meta, badges };
        console.log('[diag] badges awarded', fresh.join(','), 'had', Object.keys(meta.badges).join(','));
        setNewBadges((cur) => [...cur, ...fresh.filter((id) => !cur.includes(id))]);
      }
      if (meta !== d.meta) {
        await db.saveMeta(meta);
        d = { ...d, meta };
      }
    }

    ref.current = d;
    setRest(r);
    setData(d);
    void reschedule(d, { clearDelivered });
    if (d.settings.onboarded) void syncNativeState(nativeState(d, now));
    return d;
  }, []);

  /** רענונים רצים אחד אחרי השני, כדי ששתי פעולות מהירות לא ידרסו זו את זו */
  const refresh = useCallback(
    (clearDelivered = false) => {
      const next = busy.current.then(() => refreshNow(clearDelivered));
      busy.current = next.catch((e) => console.warn('refresh', e));
      return next;
    },
    [refreshNow],
  );

  /** סנכרון הצמיד: הרשת בצד הנייטיב; כאן מנתחים, ממזגים ושומרים. לעולם לא זורק. */
  const syncBand = useCallback((): Promise<SyncResult> => {
    if (bandBusy.current) return bandBusy.current;
    const run = (async (): Promise<SyncResult> => {
      try {
        const r = await bandSync();
        setBand({ state: r.state, host: r.host, lastSyncAt: r.lastSyncAt });
        const cur = ref.current;
        if (cur && r.bodies.length) {
          const next = applySync(cur, r);
          if (next.changed.length) await db.putBandDays(next.changed);
          if (next.bandMeta.lastPolarSync !== cur.bandMeta.lastPolarSync) await db.saveKv('bandMeta', next.bandMeta);
          if (next.changed.length || next.bandMeta.lastPolarSync !== cur.bandMeta.lastPolarSync) await refresh();
        }
        return r.result;
      } catch (e) {
        console.warn('band sync', e);
        return 'network';
      } finally {
        bandBusy.current = null;
      }
    })();
    bandBusy.current = run;
    return run;
  }, [refresh]);

  useEffect(() => {
    void refresh().then(() => syncBand());
    onPendingWater(() => void refresh());
    onBandChanged(() => void syncBand());
    void bandStatus().then(setBand);
  }, [refresh, syncBand]);

  const actions = useMemo<Actions>(() => {
    const cur = () => ref.current!;
    return {
      async updateSettings(patch) {
        const next = { ...cur().settings, ...patch };
        await db.saveSettings(next);
        // אחרי חידוש מלאי, התראת המרשם יכולה להישלח שוב בפעם הבאה
        if (cur().meta.rxAlertSent && (next.pensAtHome > 0 || next.dosesLeft > 1)) {
          await db.saveMeta({ ...cur().meta, rxAlertSent: false });
        }
        await refresh();
      },
      async updateMeta(patch) {
        await db.saveMeta({ ...cur().meta, ...patch });
        await refresh();
      },
      async saveInjection(i) {
        const isNew = i.id == null;
        await db.putInjection(i);
        if (isNew) {
          const s = cur().settings;
          const pen = consumeDose(s);
          await db.saveSettings({ ...s, dosesLeft: pen.dosesLeft, pensAtHome: pen.pensAtHome });
          let meta = cur().meta;
          if (s.dosesLeft === 1) meta = { ...meta, pensFinished: meta.pensFinished + 1 }; // המנה האחרונה בעט
          if (pen.lastDoseAlert) {
            if (s.rxAlert && !meta.rxAlertSent) {
              meta = { ...meta, rxAlertSent: true };
              void sendRxAlert();
            }
          } else if (meta.rxAlertSent && pen.dosesLeft > 1) {
            meta = { ...meta, rxAlertSent: false };
          }
          if (meta !== cur().meta) await db.saveMeta(meta);
        }
        await refresh(true);
      },
      async removeInjection(id) {
        await db.deleteInjection(id);
        await refresh();
      },
      async saveWeight(w, replaceDate) {
        const record = isNewRecord(
          cur().weights.filter((x) => x.date !== replaceDate),
          cur().settings.startKg,
          w,
        );
        if (replaceDate && replaceDate !== w.date) await db.deleteWeight(replaceDate);
        await db.putWeight(w);
        await refresh();
        return record;
      },
      async removeWeight(date) {
        await db.deleteWeight(date);
        await refresh();
      },
      async finishOnboarding(o) {
        await db.saveSettings({
          ...cur().settings,
          onboarded: true,
          startKg: o.startKg,
          injWeekday: o.weekday,
        });
        await db.saveMeta({ ...cur().meta, seedLastInjection: o.lastInjection });
        await refresh();
      },
      async backupNow() {
        const now = new Date();
        const meta = { ...cur().meta, lastBackupAt: now.getTime() };
        const saved = await saveFile(backupFileName(now), buildBackup({ ...cur(), meta }, now));
        if (!saved) return false;
        await db.saveMeta(meta);
        await refresh();
        return true;
      },
      async restore(text) {
        const parsed = parseBackup(text);
        await db.replaceAll(parsed);
        await refresh();
      },
      resync() {
        void refresh();
        // בחזרה לאפליקציה: גם סנכרון צמיד, לכל היותר פעם בדקה
        if (Date.now() - lastBandTry.current > 60000) {
          lastBandTry.current = Date.now();
          void syncBand();
        }
      },
      async addDrink(ml, kind) {
        await db.putRow('drinks', { at: Date.now(), ml: Math.round(ml), kind } as Drink);
        await refresh();
      },
      async removeDrink(id) {
        await db.deleteRow('drinks', id);
        await refresh();
      },
      async addFood(n) {
        const { kcal, protein } = calcFood(n.food, n.grams);
        const now = Date.now();
        const entry: FoodEntry = {
          date: n.date,
          meal: n.meal,
          at: n.date === dayKey(new Date()) ? now : new Date(addDays(n.date, 0) + 'T12:00:00').getTime(),
          name: n.name ?? n.food.name,
          grams: Math.round(n.grams * 10) / 10,
          kcal,
          protein,
          amount: n.amount,
          unit: n.unit,
          key: n.food.key,
          source: n.source ?? n.food.source,
        };
        if (typeof n.fluid === 'boolean') entry.fluid = n.fluid;
        await db.putRow('foods', entry);
        const prev = cur().foodMemory[n.food.key];
        const memo = { ...prev, amount: n.amount, unit: n.unit, count: (prev?.count ?? 0) + 1, last: now, food: { ...n.food, name: entry.name } };
        if (typeof n.fluid === 'boolean') memo.fluid = n.fluid;
        else delete memo.fluid;
        await db.saveKv('foodMemory', { ...cur().foodMemory, [n.food.key]: memo });
        await refresh();
      },
      async removeFood(id) {
        await db.deleteRow('foods', id);
        await refresh();
      },
      async toggleFav(key) {
        const m = cur().foodMemory[key];
        if (!m) return;
        await db.saveKv('foodMemory', { ...cur().foodMemory, [key]: { ...m, fav: !m.fav } });
        await refresh();
      },
      async saveCustomFood(c) {
        const list = [...cur().customFoods];
        const i = c.id ? list.findIndex((x) => x.id === c.id) : -1;
        const out: CustomFood = { ...c, id: c.id ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}` };
        if (i >= 0) list[i] = out;
        else list.push(out);
        await db.saveKv('customFoods', list);
        await refresh();
        return out;
      },
      async saveFeeling(f) {
        await db.putRow('feelings', f);
        await refresh();
      },
      async removeFeeling(id) {
        await db.deleteRow('feelings', id);
        await refresh();
      },
      async countMeta(key) {
        await db.saveMeta({ ...cur().meta, [key]: cur().meta[key] + 1 });
        await refresh();
      },
      clearNewBadges() {
        console.log('[diag] clearNewBadges');
        setNewBadges([]);
      },
      syncBand,
      async disconnectBand() {
        await bandDisconnect();
        setBand(await bandStatus());
      },
    };
  }, [refresh, syncBand]);

  if (!data) return <div className="boot" />;
  return <Ctx.Provider value={{ data, rest, newBadges, band, actions }}>{children}</Ctx.Provider>;
}
