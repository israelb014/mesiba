import { addDays, dayKey, diffDays, fmtDate, fmtDayMonth, fmtKg, fromDayKey } from './dates';
import type { AppData } from './db';
import { badgeById } from './badges';
import { bandAverages, bandOf, fmtDuration, fmtInt } from './band';
import { doneDays } from './streaks';
import { MEALS, MEAL_LABEL, SIDE_LABEL, type DayKey, type Meal, type Weight } from './types';
import { fmtLiters, waterByDay } from './water';

export type SummaryKind = 'daily' | 'weekly' | 'monthly';

export interface SummaryLine {
  label: string;
  value: string;
}

export interface Summary {
  kind: SummaryKind;
  from: DayKey;
  to: DayKey;
  title: string;
  lines: SummaryLine[];
  /** שקילות הטווח, לגרף החודשי */
  weights: Weight[];
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const fmtNum = (n: number) => n.toLocaleString('he-IL');
const signed = (n: number) => (Math.abs(n) < 0.05 ? 'בלי שינוי' : `${n < 0 ? 'ירידה של' : 'עלייה של'} ${fmtKg(Math.abs(n))} ק"ג`);

/** השבוע (ראשון עד שבת) שהיום נמצא בו */
export function weekOf(day: DayKey): { from: DayKey; to: DayKey } {
  const from = addDays(day, -fromDayKey(day).getDay());
  return { from, to: addDays(from, 6) };
}

export function monthOf(day: DayKey): { from: DayKey; to: DayKey } {
  const d = fromDayKey(day);
  return {
    from: dayKey(new Date(d.getFullYear(), d.getMonth(), 1)),
    to: dayKey(new Date(d.getFullYear(), d.getMonth() + 1, 0)),
  };
}

const MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];

function feelingsText(data: AppData, from: DayKey, to: DayKey): string {
  const count = new Map<string, number>();
  for (const f of data.feelings) {
    const k = dayKey(new Date(f.at));
    if (k < from || k > to) continue;
    for (const t of f.tags) count.set(t, (count.get(t) ?? 0) + 1);
  }
  if (!count.size) return 'לא דווח';
  return [...count.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([t, n]) => (n > 1 ? `${t} ×${n}` : t))
    .join(' · ');
}

export function dailySummary(data: AppData, day: DayKey): Summary {
  const foods = data.foods.filter((f) => f.date === day);
  const meals = MEALS.filter((m) => foods.some((f) => f.meal === m));
  const ml = waterByDay(data).get(day) ?? 0;
  const w = data.weights.find((x) => x.date === day);
  const feel = data.feelings.filter((f) => dayKey(new Date(f.at)) === day);
  const lines: SummaryLine[] = [
    { label: 'מים', value: `${fmtLiters(ml)} / ${fmtLiters(data.settings.waterGoalMl)} ליטר` },
    { label: 'ארוחות שנרשמו', value: meals.length ? meals.map((m: Meal) => MEAL_LABEL[m]).join(' · ') : 'לא נרשמו' },
    { label: 'קלוריות', value: foods.length ? fmtNum(Math.round(foods.reduce((s, f) => s + f.kcal, 0))) : '—' },
    { label: 'חלבון', value: foods.length ? `${fmtNum(round1(foods.reduce((s, f) => s + f.protein, 0)))} ג'` : '—' },
    { label: 'משקל', value: w ? `${fmtKg(w.kg)} ק"ג` : 'לא נשקלת' },
    {
      label: 'הרגשה',
      value: feel.length ? [...new Set(feel.flatMap((f) => f.tags))].join(' · ') : 'לא דווח',
    },
  ];
  // מהצמיד: רק כשיש נתונים
  const b = bandOf(data.band, day);
  if (b?.steps != null) lines.push({ label: 'צעדים', value: fmtInt(b.steps) });
  if (b?.sleep) lines.push({ label: 'שינה', value: `${fmtDuration(b.sleep.minutes)}${b.sleep.score != null ? ` · ציון ${b.sleep.score}` : ''}` });
  if (b?.hr?.avg != null) lines.push({ label: 'דופק ממוצע', value: String(b.hr.avg) });
  if (b?.hr?.resting != null) lines.push({ label: 'דופק מנוחה', value: String(b.hr.resting) });
  return { kind: 'daily', from: day, to: day, title: `סיכום יומי · ${fmtDate(day)}`, lines, weights: [] };
}

function rangeSummary(data: AppData, kind: 'weekly' | 'monthly', from: DayKey, to: DayKey, today: DayKey): Summary {
  const end = to > today ? today : to;
  const days = Math.max(1, diffDays(from, end) + 1);
  const inRange = data.weights.filter((w) => w.date >= from && w.date <= to);
  const before = [...data.weights].reverse().find((w) => w.date < from);
  const base = before?.kg ?? inRange[0]?.kg ?? null;
  const last = inRange.length ? inRange[inRange.length - 1].kg : null;
  const byDay = waterByDay(data);
  let total = 0;
  for (let k = from; k <= end; k = addDays(k, 1)) total += byDay.get(k) ?? 0;
  const goalDays = [...doneDays(data, 'water')].filter((k) => k >= from && k <= to).length;
  const inj = data.injections
    .filter((i) => {
      const k = dayKey(new Date(i.at));
      return k >= from && k <= to;
    })
    .sort((a, b) => a.at - b.at);
  const badges = Object.entries(data.meta.badges ?? {})
    .filter(([, at]) => {
      const k = dayKey(new Date(at));
      return k >= from && k <= to;
    })
    .map(([id]) => badgeById(id)?.name)
    .filter((n): n is string => !!n);
  const foods = data.foods.filter((f) => f.date >= from && f.date <= to);
  const foodDays = new Set(foods.map((f) => f.date)).size;

  const lines: SummaryLine[] = [
    { label: 'שינוי משקל', value: base != null && last != null ? signed(last - base) : 'אין שקילות' },
    { label: 'ממוצע מים ביום', value: `${fmtLiters(total / days)} ליטר` },
    { label: 'ימי עמידה ביעד המים', value: `${goalDays} מתוך ${days}` },
    {
      label: inj.length > 1 ? 'זריקות' : 'זריקה',
      value: inj.length
        ? inj.map((i) => `${fmtDayMonth(dayKey(new Date(i.at)))} · צד ${SIDE_LABEL[i.side]} · ${i.doseMg} מ"ג`).join('\n')
        : 'לא נרשמה',
    },
    { label: 'ימים עם יומן אוכל', value: `${foodDays} מתוך ${days}` },
    { label: 'הרגשות שדווחו', value: feelingsText(data, from, to) },
    { label: 'תגים חדשים', value: badges.length ? badges.join(' · ') : 'אין' },
  ];
  const band = bandAverages(data.band, from, to);
  if (band.steps != null) lines.push({ label: 'ממוצע צעדים ביום', value: fmtInt(band.steps) });
  if (band.sleepMin != null) lines.push({ label: 'ממוצע שינה בלילה', value: fmtDuration(band.sleepMin) });
  if (band.avgHr != null) lines.push({ label: 'דופק ממוצע', value: String(Math.round(band.avgHr)) });
  if (band.restingHr != null) lines.push({ label: 'דופק מנוחה ממוצע', value: String(Math.round(band.restingHr)) });
  const d = fromDayKey(from);
  const title =
    kind === 'weekly' ? `סיכום שבועי · ${fmtDayMonth(from)}–${fmtDayMonth(to)}` : `סיכום חודשי · ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
  return { kind, from, to, title, lines, weights: kind === 'monthly' ? inRange : [] };
}

/** סיכום לפי סוג ולפי היסט אחורה (0 = התקופה הנוכחית) */
export function summaryFor(data: AppData, kind: SummaryKind, back: number, today: DayKey): Summary {
  if (kind === 'daily') return dailySummary(data, addDays(today, -back));
  if (kind === 'weekly') {
    const w = weekOf(addDays(today, -7 * back));
    return rangeSummary(data, 'weekly', w.from, w.to, today);
  }
  const d = fromDayKey(today);
  const m = monthOf(dayKey(new Date(d.getFullYear(), d.getMonth() - back, 1)));
  return rangeSummary(data, 'monthly', m.from, m.to, today);
}
