import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import type { BandStatus, SyncResult } from './band';

interface MesibaPlugin {
  isIgnoringBattery(): Promise<{ value: boolean }>;
  requestIgnoreBattery(): Promise<void>;
  saveFile(o: { name: string; content: string; mime: string }): Promise<{ saved: boolean }>;
  installApk(o: { url: string }): Promise<void>;
  syncState(o: { json: string }): Promise<void>;
  drainPending(): Promise<{ items: PendingDrink[] }>;
  consumeRoute(): Promise<{ route: string | null }>;
  shareImage(o: { name: string; base64: string; text: string }): Promise<void>;
  scanBarcode(): Promise<{ code: string | null; denied?: boolean }>;
  pinWidget(o: { size: 'small' | 'medium' }): Promise<{ supported: boolean }>;
  bandStatus(): Promise<BandStatus>;
  bandSync(): Promise<BandStatus & { result: SyncResult; bodies: string[] }>;
  bandDisconnect(): Promise<void>;
  shareText(o: { text: string; title: string }): Promise<void>;
  addListener(event: 'bandChanged', cb: () => void): Promise<PluginListenerHandle>;
  addListener(event: 'downloadProgress', cb: (e: { percent: number }) => void): Promise<PluginListenerHandle>;
  addListener(event: 'pendingWater', cb: () => void): Promise<PluginListenerHandle>;
  addListener(event: 'route', cb: (e: { route: string }) => void): Promise<PluginListenerHandle>;
}

/** שתייה שנרשמה בצד הנייטיב (כפתור בהתראה או בווידג'ט) ומחכה להיכנס למסד */
export interface PendingDrink {
  at: number;
  ml: number;
  kind: 'bottle' | 'cup';
  src: 'notif' | 'widget';
}

/** תמונת המצב שהצד הנייטיב צריך: לווידג'ט, לתזכורות המים ולכפתורי הרישום המהיר */
export interface NativeState {
  v: 1;
  day: string;
  waterMl: number;
  lastDrinkAt: number | null;
  goalMl: number;
  bottleMl: number;
  cupMl: number;
  rem: { on: boolean; everyMin: number; from: string; to: string };
  blocked: [number, number][];
  blockedUntil: number;
  inj: { next: string; last: string | null; side: string; dose: string };
}

const Mesiba = registerPlugin<MesibaPlugin>('Mesiba');

export const isNative = Capacitor.isNativePlatform();

export async function isIgnoringBattery(): Promise<boolean> {
  if (!isNative) return true;
  try {
    return (await Mesiba.isIgnoringBattery()).value;
  } catch {
    return false;
  }
}

export async function requestIgnoreBattery(): Promise<void> {
  if (isNative) await Mesiba.requestIgnoreBattery();
}

/** פותח את חלון השמירה של אנדרואיד. מחזיר false אם בוטל. */
export async function saveFile(name: string, content: string): Promise<boolean> {
  if (isNative) {
    return (await Mesiba.saveFile({ name, content, mime: 'application/json' })).saved;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  return true;
}

export async function installApk(url: string, onProgress: (p: number) => void): Promise<void> {
  if (!isNative) {
    window.open(url, '_blank');
    return;
  }
  const h = await Mesiba.addListener('downloadProgress', (e: { percent: number }) => onProgress(e.percent));
  try {
    await Mesiba.installApk({ url });
  } finally {
    h.remove();
  }
}

let lastState = '';

export async function syncNativeState(state: NativeState): Promise<void> {
  if (!isNative) return;
  const json = JSON.stringify(state);
  if (json === lastState) return;
  lastState = json;
  try {
    await Mesiba.syncState({ json });
  } catch (e) {
    lastState = '';
    console.warn('syncState', e);
  }
}

export async function drainPendingDrinks(): Promise<PendingDrink[]> {
  if (!isNative) return [];
  try {
    return (await Mesiba.drainPending()).items ?? [];
  } catch {
    return [];
  }
}

export function onPendingWater(cb: () => void): void {
  if (isNative) void Mesiba.addListener('pendingWater', cb);
}

/** ניווט שהגיע מהצד הנייטיב (לחיצה על תזכורת המים) */
export function onNativeRoute(cb: (route: string) => void): void {
  if (!isNative) return;
  void Mesiba.addListener('route', (e) => e.route && cb(e.route));
  void Mesiba.consumeRoute()
    .then((r) => r.route && cb(r.route))
    .catch(() => {});
}

/** משתף תמונת PNG דרך חלון השיתוף של אנדרואיד */
export async function shareImage(name: string, dataUrl: string, text: string): Promise<void> {
  const base64 = dataUrl.split(',')[1] ?? '';
  if (isNative) {
    await Mesiba.shareImage({ name, base64, text });
    return;
  }
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = name;
  a.click();
}

/** סורק ברקוד במצלמה. null = בוטל או לא זמין (עוברים להקלדה). ההרשאה מתבקשת כאן, בסריקה הראשונה. */
export async function scanBarcode(): Promise<{ code: string | null; denied: boolean }> {
  if (!isNative) return { code: null, denied: false };
  try {
    const r = await Mesiba.scanBarcode();
    return { code: r.code ?? null, denied: !!r.denied };
  } catch {
    return { code: null, denied: false };
  }
}

export async function pinWidget(size: 'small' | 'medium'): Promise<boolean> {
  if (!isNative) return false;
  try {
    return (await Mesiba.pinWidget({ size })).supported;
  } catch {
    return false;
  }
}

/* ---------- צמיד ---------- */

const NO_BAND: BandStatus = { state: 'none', host: null, lastSyncAt: null };

export async function bandStatus(): Promise<BandStatus> {
  if (!isNative) return NO_BAND;
  try {
    const r = await Mesiba.bandStatus();
    return { state: r.state ?? 'none', host: r.host ?? null, lastSyncAt: r.lastSyncAt ?? null };
  } catch {
    return NO_BAND;
  }
}

/** מריץ סנכרון בצד הנייטיב ומחזיר את גופי התשובות (כולל מה שנאסף ברקע). האסימון לא עובר דרך כאן. */
export async function bandSync(): Promise<BandStatus & { result: SyncResult; bodies: string[] }> {
  if (!isNative) return { ...NO_BAND, result: 'none', bodies: [] };
  try {
    const r = await Mesiba.bandSync();
    return { state: r.state ?? 'none', host: r.host ?? null, lastSyncAt: r.lastSyncAt ?? null, result: r.result ?? 'none', bodies: r.bodies ?? [] };
  } catch {
    return { ...(await bandStatus()), result: 'network', bodies: [] };
  }
}

export async function bandDisconnect(): Promise<void> {
  if (isNative) await Mesiba.bandDisconnect();
}

export function onBandChanged(cb: () => void): void {
  if (isNative) void Mesiba.addListener('bandChanged', cb);
}

/** משתף טקסט דרך חלון השיתוף של אנדרואיד */
export async function shareText(text: string, title: string): Promise<void> {
  if (isNative) {
    await Mesiba.shareText({ text, title });
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  a.download = `${title}.txt`;
  a.click();
}
