import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { backupFileName, buildBackup, parseBackup } from './lib/backup';
import * as db from './lib/db';
import type { AppData } from './lib/db';
import { consumeDose, isNewRecord } from './lib/logic';
import { saveFile } from './lib/native';
import { reschedule, sendRxAlert } from './lib/notifications';
import type { DayKey, Injection, Meta, Settings, Weight } from './lib/types';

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
}

interface Store {
  data: AppData;
  actions: Actions;
}

const Ctx = createContext<Store | null>(null);

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('store missing');
  return s;
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData | null>(null);
  const ref = useRef<AppData | null>(null);

  const refresh = useCallback(async (clearDelivered = false) => {
    const d = await db.loadAll();
    ref.current = d;
    setData(d);
    void reschedule(d, { clearDelivered });
    return d;
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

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
          const meta = cur().meta;
          if (pen.lastDoseAlert) {
            if (s.rxAlert && !meta.rxAlertSent) {
              await db.saveMeta({ ...meta, rxAlertSent: true });
              void sendRxAlert();
            }
          } else if (meta.rxAlertSent && pen.dosesLeft > 1) {
            await db.saveMeta({ ...meta, rxAlertSent: false });
          }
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
        if (ref.current) void reschedule(ref.current);
      },
    };
  }, [refresh]);

  if (!data) return <div className="boot" />;
  return <Ctx.Provider value={{ data, actions }}>{children}</Ctx.Provider>;
}
