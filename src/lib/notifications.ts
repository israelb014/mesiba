import { LocalNotifications } from '@capacitor/local-notifications';
import type { AppData } from './db';
import { dayKey } from './dates';
import { isNative } from './native';
import { HORIZON_DAYS, planNotifications, type PlannedKind } from './schedule';
import { blockedWindows, windowAt } from './shabbat';

const CHANNEL: Record<PlannedKind, string> = {
  inject: 'injection',
  repeat: 'injection',
  weigh: 'weight',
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
      await LocalNotifications.registerActionTypes({
        types: [{ id: INJECT_ACTION_TYPE, actions: [{ id: 'done', title: 'הזרקתי' }] }],
      });
    })().catch((e) => console.warn('notifications setup', e));
  }
  return ready;
}

/** מאזין ללחיצה על התראת זריקה או על הכפתור "הזרקתי" שבה */
export function initNotifications(onInject: () => void): void {
  if (!isNative || listening) return;
  listening = true;
  void LocalNotifications.addListener('localNotificationActionPerformed', (e) => {
    if (e.notification.actionTypeId === INJECT_ACTION_TYPE) onInject();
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
  if (opts.clearDelivered) {
    try {
      await LocalNotifications.removeAllDeliveredNotifications();
    } catch {
      /* לא קריטי */
    }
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
