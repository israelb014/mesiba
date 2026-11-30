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
