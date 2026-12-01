import 'fake-indexeddb/auto';
import { openDB } from 'idb';
import { describe, expect, it } from 'vitest';
import { MIGRATIONS, SCHEMA_VERSION, closeDb, loadAll, putBandDays, putRow } from '../src/lib/db';

describe('migration של מסד הנתונים', () => {
  it('התקנה של 1.0.x (סכימה 1) עם נתונים עולה לסכימה 2 בלי לאבד כלום', async () => {
    // מסד כמו שגרסה 1.0.2 יצרה אותו
    const v1 = await openDB('mesiba', 1, {
      upgrade(db, _o, _n, tx) {
        MIGRATIONS[1](db, tx as never);
      },
    });
    await v1.put('kv', { onboarded: true, injWeekday: 2, startKg: 82, doseMg: 5, dosesLeft: 3 }, 'settings');
    await v1.put('kv', { installedAt: 1000, lastBackupAt: 5000, seedLastInjection: '2026-11-20', rxAlertSent: false }, 'meta');
    await v1.put('injections', { at: 1795000000000, doseMg: 5, side: 'left', site: 'belly' });
    await v1.put('weights', { date: '2026-11-29', kg: 81.2 });
    await v1.put('weights', { date: '2026-11-30', kg: 80.9 });
    expect([...v1.objectStoreNames]).toEqual(['injections', 'kv', 'weights']);
    v1.close();

    expect(SCHEMA_VERSION).toBe(3);
    const data = await loadAll();
    expect(data.injections).toHaveLength(1);
    expect(data.injections[0]).toMatchObject({ doseMg: 5, side: 'left' });
    expect(data.weights.map((w) => w.kg)).toEqual([81.2, 80.9]);
    expect(data.settings).toMatchObject({ onboarded: true, injWeekday: 2, startKg: 82, doseMg: 5, dosesLeft: 3 });
    expect(data.meta).toMatchObject({ installedAt: 1000, lastBackupAt: 5000, seedLastInjection: '2026-11-20' });
    // ההגדרות והנתונים החדשים קיימים, עם ברירות מחדל
    expect(data.settings).toMatchObject({ waterGoalMl: 2000, bottleMl: 700, cupMl: 200, mealBreakfast: '08:30', sumDailyTime: '21:00' });
    expect(data.meta).toMatchObject({ badges: {}, quotePlan: {}, pensFinished: 0 });
    expect(data.drinks).toEqual([]);
    expect(data.foods).toEqual([]);
    expect(data.feelings).toEqual([]);
    expect(data.customFoods).toEqual([]);
    expect(data.foodMemory).toEqual({});
    expect(data.band).toEqual([]);
    expect(data.bandMeta).toEqual({ lastPolarSync: null });

    // והמאגרים החדשים שמישים
    await putRow('drinks', { at: 1795000500000, ml: 200, kind: 'cup' } as never);
    expect((await loadAll()).drinks).toHaveLength(1);
    await closeDb();
    const raw = await openDB('mesiba');
    expect(raw.version).toBe(3);
    expect([...raw.objectStoreNames]).toEqual(['band', 'drinks', 'feelings', 'foods', 'injections', 'kv', 'weights']);
    raw.close();
  });

  it('התקנה של 1.1.0 (סכימה 2) עם נתונים עולה לסכימה 3, ומאגר הצמיד נוסף', async () => {
    const { deleteDB } = await import('idb');
    await closeDb();
    await deleteDB('mesiba');
    const v2 = await openDB('mesiba', 2, {
      upgrade(db, old, _n, tx) {
        for (let v = old + 1; v <= 2; v++) MIGRATIONS[v](db, tx as never);
      },
    });
    await v2.put('kv', { onboarded: true, waterGoalMl: 2500 }, 'settings');
    await v2.put('weights', { date: '2026-12-01', kg: 80 });
    await v2.put('drinks', { at: 1795000500000, ml: 700, kind: 'bottle' });
    await v2.put('foods', { date: '2026-12-01', meal: 'lunch', at: 1, name: 'סלט', grams: 100, kcal: 50, protein: 2, amount: 100, unit: 'גרם' });
    await v2.put('feelings', { at: 1795000600000, tags: ['מצוין'], level: 1 });
    v2.close();

    const data = await loadAll();
    expect(data.settings.waterGoalMl).toBe(2500);
    expect(data.weights).toHaveLength(1);
    expect(data.drinks).toHaveLength(1);
    expect(data.foods).toHaveLength(1);
    expect(data.feelings).toHaveLength(1);
    expect(data.band).toEqual([]);
    await putBandDays([{ date: '2026-12-01', updatedAt: '', steps: 100, distanceM: null, activeKcal: null, totalKcal: null, sleep: null, recharge: null, hr: null, workouts: [] }]);
    expect((await loadAll()).band[0].steps).toBe(100);
    await closeDb();
  });
});
