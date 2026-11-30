export const REPO = 'israelb014/mesiba';
export const APP_VERSION: string = __APP_VERSION__;

export interface UpdateInfo {
  version: string;
  url: string;
}

export function compareVersions(a: string, b: string): number {
  const pa = a.replace(/^v/, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.replace(/^v/, '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d > 0 ? 1 : -1;
  }
  return 0;
}

/** בודק מול GitHub Releases. מחזיר null אם אין גרסה חדשה. זורק שגיאה אם אין רשת. */
export async function checkUpdate(): Promise<UpdateInfo | null> {
  const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
    headers: { Accept: 'application/vnd.github+json' },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('update check failed');
  const rel = (await res.json()) as {
    tag_name?: string;
    assets?: { name: string; browser_download_url: string }[];
  };
  const version = (rel.tag_name ?? '').replace(/^v/, '');
  const apk = rel.assets?.find((a) => a.name.endsWith('.apk'));
  if (!version || !apk) return null;
  return compareVersions(version, APP_VERSION) > 0
    ? { version, url: apk.browser_download_url }
    : null;
}
