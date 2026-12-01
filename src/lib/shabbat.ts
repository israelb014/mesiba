import { HebrewCalendar, Location } from '@hebcal/core';

/** חלון שבו לא נשלחות התראות: מהדלקת נרות ועד צאת השבת/החג */
export interface BlockedWindow {
  start: Date;
  end: Date;
}

const RAMLA = new Location(31.93, 34.87, true, 'Asia/Jerusalem', 'Ramla', 'IL');
const DAY = 86400000;

export function blockedWindows(from: Date, to: Date): BlockedWindow[] {
  const events = HebrewCalendar.calendar({
    start: new Date(from.getTime() - 4 * DAY),
    end: new Date(to.getTime() + 4 * DAY),
    location: RAMLA,
    candlelighting: true,
    il: true,
  });
  const timed: { t: Date; kind: 'candles' | 'havdalah' }[] = [];
  for (const e of events) {
    const desc = e.getDesc();
    const t = (e as unknown as { eventTime?: Date }).eventTime;
    if (!t) continue;
    if (desc === 'Candle lighting') timed.push({ t, kind: 'candles' });
    else if (desc === 'Havdalah') timed.push({ t, kind: 'havdalah' });
  }
  timed.sort((a, b) => a.t.getTime() - b.t.getTime());
  const out: BlockedWindow[] = [];
  let open: Date | null = null;
  for (const e of timed) {
    if (e.kind === 'candles') {
      if (!open) open = e.t;
    } else if (open) {
      out.push({ start: open, end: e.t });
      open = null;
    }
  }
  return out;
}

export function windowAt(windows: BlockedWindow[], t: Date): BlockedWindow | null {
  const ms = t.getTime();
  for (const w of windows) if (ms >= w.start.getTime() && ms <= w.end.getTime()) return w;
  return null;
}

const restCache = new Map<string, Set<string>>();

/** ימי מנוחה בטווח (מפתחות יום): שבתות וימי חג. ביום כזה לא נשבר רצף. */
export function restDays(from: Date, to: Date): Set<string> {
  const key = `${from.toDateString()}|${to.toDateString()}`;
  const hit = restCache.get(key);
  if (hit) return hit;
  const p2 = (n: number) => String(n).padStart(2, '0');
  const out = new Set<string>();
  const windows = blockedWindows(from, to);
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate(), 12, 0, 0, 0);
  for (; d.getTime() <= to.getTime() + DAY; d.setDate(d.getDate() + 1)) {
    if (d.getDay() === 6 || windowAt(windows, d)) out.add(`${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`);
  }
  if (restCache.size > 8) restCache.clear();
  restCache.set(key, out);
  return out;
}
