import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

interface MesibaPlugin {
  isIgnoringBattery(): Promise<{ value: boolean }>;
  requestIgnoreBattery(): Promise<void>;
  saveFile(o: { name: string; content: string; mime: string }): Promise<{ saved: boolean }>;
  installApk(o: { url: string }): Promise<void>;
  addListener(
    event: 'downloadProgress',
    cb: (e: { percent: number }) => void,
  ): Promise<PluginListenerHandle>;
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
  const h = await Mesiba.addListener('downloadProgress', (e) => onProgress(e.percent));
  try {
    await Mesiba.installApk({ url });
  } finally {
    h.remove();
  }
}
