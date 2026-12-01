import { LocalNotifications } from '@capacitor/local-notifications';
import type { AppData } from './db';
import { dayKey } from './dates';
import type { Meal } from './types';
import { isNative } from './native';
import { HORIZON_DAYS, planNotifications, type PlannedKind } from './schedule';
import { blockedWindows, windowAt } from './shabbat';

const CHANNEL: Record<PlannedKind, string> = {
  inject: 'injection',
  repeat: 'injection',
  weigh: 'weight',
  meal: 'meals',
  sumDaily: 'summaries',
  sumWeekly: 'summaries',
  sumMonthly: 'summaries',
  backup: 'general',
};
const INJECT_ACTION_TYPE = 'INJECT';
const RX_ID = 9000;

let ready: Promise<void> | null = null;
let listening = false;

/** יוצר ערוצים (זריקה, שקילה, כללי) וכפתור פעולה — פעם אחת */
function setup(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      await LocalNotifications.createChannel({
        id: 'injection',
        name: 'זריקה',
        description: 'תזכורות ליום הזריקה',
        importance: 5,
        visibility: 1,
        vibration: true,
      });
      await LocalNotifications.createChannel({
        id: 'weight',
        name: 'שקילה',
        description: 'תזכורת שקילה יומית',
        importance: 3,
        visibility: 1,
      });
      await LocalNotifications.createChannel({
        id: 'general',
        name: 'כללי',
        description: 'גיבוי, מרשם ועדכונים',
        importance: 3,
        visibility: 1,
      });
      await LocalNotifications.createChannel({
        id: 'water',
        name: 'מים',
        description: 'תזכורות שתייה',
        importance: 3,
        visibility: 1,
      });
      await LocalNotifications.createChannel({
        id: 'meals',
        name: 'ארוחות',
        description: 'תזכורת לרשום ארוחה',
        importance: 3,
        visibility: 1,
      });
      await LocalNotifications.createChannel({
        id: 'summaries',
        name: 'סיכומים',
        description: 'סיכום יומי, שבועי וחודשי',
        importance: 3,
        visibility: 1,
      });
      await LocalNotifications.registerActionTypes({
        types: [{ id: INJECT_ACTION_TYPE, actions: [{ id: 'done', title: 'הזרקתי' }] }],
      });
    })().catch((e) => console.warn('notifications setup', e));
  }
  return ready;
}

/** מאזין ללחיצה על התראה: זריקה (או הכפתור "הזרקתי" שבה) פותחת את האישור, והשאר מנווטות למסך שלהן */
export function initNotifications(onInject: () => void, onRoute: (route: string) => void): void {
  if (!isNative || listening) return;
  listening = true;
  void LocalNotifications.addListener('localNotificationActionPerformed', (e) => {
    const route = (e.notification.extra as { route?: string } | undefined)?.route;
    if (e.notification.actionTypeId === INJECT_ACTION_TYPE) onInject();
    else if (route) onRoute(route);
  });
  void setup();
}

export async function hasNotificationPermission(): Promise<boolean> {
  if (!isNative) return false;
  try {
    return (await LocalNotifications.checkPermissions()).display === 'granted';
  } catch {
    return false;
  }
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (!isNative) return false;
  try {
    const r = await LocalNotifications.requestPermissions();
    return r.display === 'granted';
  } catch {
    return false;
  }
}

let chain: Promise<void> = Promise.resolve();

/** מבטל את כל ההתראות המתוזמנות ומתזמן מחדש 8 שבועות קדימה */
export function reschedule(data: AppData, opts: { clearDelivered?: boolean } = {}): Promise<void> {
  if (!isNative) return Promise.resolve();
  chain = chain.then(() => doReschedule(data, opts)).catch((e) => console.warn('reschedule', e));
  return chain;
}

async function doReschedule(data: AppData, opts: { clearDelivered?: boolean }): Promise<void> {
  await setup();
  const pending = await LocalNotifications.getPending();
  const cancel = pending.notifications.filter((n) => n.id !== RX_ID).map((n) => ({ id: n.id }));
  if (cancel.length) await LocalNotifications.cancel({ notifications: cancel });
  try {
    if (opts.clearDelivered) {
      await LocalNotifications.removeAllDeliveredNotifications();
    } else {
      // תזכורת ארוחה שכבר מוצגת נעלמת ברגע שהארוחה נרשמה
      const today = dayKey(new Date());
      const logged = new Set(data.foods.filter((f) => f.date === today).map((f) => f.meal));
      const order: Meal[] = ['breakfast', 'lunch', 'dinner'];
      const shown = await LocalNotifications.getDeliveredNotifications();
      const gone = shown.notifications.filter((n) => n.id >= 6000 && n.id < 7000 && logged.has(order[(n.id - 6000) % 3]));
      if (gone.length) await LocalNotifications.removeDeliveredNotifications({ notifications: gone });
    }
  } catch {
    /* לא קריטי */
  }
  if (!data.settings.onboarded) return;
  if (!(await hasNotificationPermission())) return;

  const now = new Date();
  const windows = blockedWindows(now, new Date(now.getTime() + (HORIZON_DAYS + 7) * 86400000));
  const today = dayKey(now);
  const plan = planNotifications({
    now,
    settings: data.settings,
    injections: data.injections,
    seedLastInjection: data.meta.seedLastInjection,
    weighedToday: data.weights.some((w) => w.date === today),
    lastBackupAt: data.meta.lastBackupAt,
    installedAt: data.meta.installedAt,
    windows,
    quotes: data.meta.quotePlan,
    mealsToday: [...new Set(data.foods.filter((f) => f.date === today).map((f) => f.meal as Meal))],
  });
  if (!plan.length) return;
  await LocalNotifications.schedule({
    notifications: plan.map((p) => ({
      id: p.id,
      title: p.title,
      body: p.body,
      channelId: CHANNEL[p.kind],
      actionTypeId: p.kind === 'inject' || p.kind === 'repeat' ? INJECT_ACTION_TYPE : undefined,
      schedule: { at: p.at, allowWhileIdle: true },
      autoCancel: true,
      extra: p.route ? { route: p.route } : undefined,
    })),
  });
}

/** התראה חד-פעמית: נשארה זריקה אחרונה ואין עטים בבית */
export async function sendRxAlert(): Promise<void> {
  if (!isNative || !(await hasNotificationPermission())) return;
  await setup();
  const now = new Date();
  const windows = blockedWindows(now, new Date(now.getTime() + 7 * 86400000));
  const w = windowAt(windows, now);
  const at = w ? new Date(w.end.getTime() + 3600000) : new Date(now.getTime() + 4000);
  await LocalNotifications.schedule({
    notifications: [
      {
        id: RX_ID,
        title: 'נשארה זריקה אחרונה',
        body: 'הגיע הזמן להזמין מרשם',
        channelId: 'general',
        schedule: { at, allowWhileIdle: true },
      },
    ],
  });
}
