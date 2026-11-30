import { addDays, atTime, dayKey, weekdayOf } from './dates';
import { lastInjectionDay, nextInjectionDate, opposite, suggestedSide } from './logic';
import { windowAt, type BlockedWindow } from './shabbat';
import { SIDE_LABEL, SITE_LABEL, type DayKey, type Injection, type Settings } from './types';

export type PlannedKind = 'inject' | 'repeat' | 'weigh' | 'backup';

export interface Planned {
  id: number;
  kind: PlannedKind;
  at: Date;
  title: string;
  body: string;
}

export interface PlanInput {
  now: Date;
  settings: Settings;
  injections: Injection[];
  seedLastInjection: DayKey | null;
  weighedToday: boolean;
  lastBackupAt: number | null;
  installedAt: number;
  windows: BlockedWindow[];
}

export const HORIZON_DAYS = 56; // 8 שבועות
export const MAX_REPEATS = 120;
const HOUR = 3600000;
const QUIET_FROM = '22:00';
const DAY_START = '09:00';

function prevDaySameTime(t: Date): Date {
  const d = new Date(t);
  d.setDate(d.getDate() - 1);
  return d;
}

/**
 * תזכורת זריקה שנופלת בשבת/חג מוקדמת ליום החול האחרון שלפניו באותה שעה,
 * אבל לא אחרי שעתיים לפני הדלקת נרות.
 */
export function adjustInjectionReminder(t: Date, windows: BlockedWindow[]): Date {
  let cur = new Date(t);
  let moved = false;
  for (let guard = 0; guard < 10; guard++) {
    const w = windowAt(windows, cur);
    if (!w) break;
    moved = true;
    if (dayKey(w.start) === dayKey(cur)) return new Date(w.start.getTime() - 2 * HOUR);
    cur = prevDaySameTime(cur);
  }
  if (moved) {
    const k = dayKey(cur);
    for (const w of windows) {
      if (dayKey(w.start) === k && cur.getTime() > w.start.getTime() - 2 * HOUR) {
        return new Date(w.start.getTime() - 2 * HOUR);
      }
    }
  }
  return cur;
}

/**
 * תזכורות חוזרות: כל X שעות עד 22:00, ובימים הבאים מ-09:00 עד 22:00.
 * בשבת/חג מדולגות ומתחדשות שעה אחרי הצאת.
 */
export function repeatTimes(
  start: Date,
  hours: number,
  windows: BlockedWindow[],
  until: Date,
): Date[] {
  const step = Math.max(1, hours) * HOUR;
  const chain = (first: Date, day: DayKey, into: Date[]) => {
    const limit = atTime(day, QUIET_FROM).getTime();
    for (let t = first.getTime(); t <= limit; t += step) into.push(new Date(t));
  };
  let grid: Date[] = [];
  let day = dayKey(start);
  chain(new Date(start.getTime() + step), day, grid);
  for (;;) {
    day = addDays(day, 1);
    const first = atTime(day, DAY_START);
    if (first.getTime() > until.getTime()) break;
    chain(first, day, grid);
  }
  for (const w of windows) {
    if (w.end.getTime() <= start.getTime() || w.end.getTime() > until.getTime()) continue;
    const endDay = dayKey(w.end);
    grid = grid.filter((t) => !(dayKey(t) === endDay && t.getTime() > w.end.getTime()));
    const resume = new Date(w.end.getTime() + HOUR);
    if (dayKey(resume) === endDay) chain(resume, endDay, grid);
  }
  return grid
    .filter((t) => t.getTime() <= until.getTime() && !windowAt(windows, t))
    .sort((a, b) => a.getTime() - b.getTime());
}

export function planNotifications(input: PlanInput): Planned[] {
  const { now, settings: s, windows } = input;
  const nowMs = now.getTime();
  const today = dayKey(now);
  const until = new Date(nowMs + HORIZON_DAYS * 86400000);
  const out: Planned[] = [];

  // --- זריקה ---
  const last = lastInjectionDay(input.injections, input.seedLastInjection);
  const firstDue = nextInjectionDate(last, s.injWeekday, today);
  const firstSide = suggestedSide(input.injections, s);
  const detail = `${s.doseMg} מ"ג · ${SITE_LABEL[s.site]}`;
  let pendingStart: Date | null = null;
  for (let i = 0; ; i++) {
    const due = addDays(firstDue, 7 * i);
    const raw = atTime(due, s.injTime);
    if (raw.getTime() > until.getTime()) break;
    const at = adjustInjectionReminder(raw, windows);
    if (i === 0) pendingStart = at;
    if (at.getTime() <= nowMs) continue;
    const side = s.rotation && i % 2 === 1 ? opposite(firstSide) : firstSide;
    out.push({
      id: 100 + i,
      kind: 'inject',
      at,
      title: `היום יום זריקה · צד ${SIDE_LABEL[side]}`,
      body: detail,
    });
  }
  if (s.repeatOn && pendingStart) {
    const times = repeatTimes(pendingStart, s.repeatHours, windows, until)
      .filter((t) => t.getTime() > nowMs)
      .slice(0, MAX_REPEATS);
    times.forEach((at, i) =>
      out.push({
        id: 1000 + i,
        kind: 'repeat',
        at,
        title: `עוד לא סימנת זריקה · צד ${SIDE_LABEL[firstSide]}`,
        body: detail,
      }),
    );
  }

  // --- שקילה ---
  if (s.weighOn) {
    for (let d = 0; d <= HORIZON_DAYS; d++) {
      const k = addDays(today, d);
      if (!s.weighDays.includes(weekdayOf(k))) continue;
      if (d === 0 && input.weighedToday) continue;
      const at = atTime(k, s.weighTime);
      if (at.getTime() <= nowMs || windowAt(windows, at)) continue;
      out.push({
        id: 3000 + d,
        kind: 'weigh',
        at,
        title: 'בוקר טוב',
        body: 'הגיע הזמן להישקל',
      });
    }
  }

  // --- גיבוי ---
  if (s.backupOn) {
    const base = input.lastBackupAt ?? input.installedAt;
    const dueDay = addDays(dayKey(new Date(base)), Math.max(1, s.backupDays));
    for (let i = 0; i < 60; i++) {
      let k = addDays(dueDay, 7 * i);
      let at = atTime(k, '10:00');
      if (at.getTime() > until.getTime()) break;
      for (let g = 0; g < 6 && windowAt(windows, at); g++) {
        k = addDays(k, 1);
        at = atTime(k, '10:00');
      }
      if (at.getTime() <= nowMs) continue;
      out.push({
        id: 5000 + i,
        kind: 'backup',
        at,
        title: 'הגיע הזמן לגבות',
        body: input.lastBackupAt
          ? `עברו ${s.backupDays} ימים מהגיבוי האחרון`
          : 'עוד לא נעשה גיבוי של הנתונים',
      });
    }
  }

  return out.sort((a, b) => a.at.getTime() - b.at.getTime());
}
