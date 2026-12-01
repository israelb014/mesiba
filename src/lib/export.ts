// "ייצוא לניתוח": טקסט פשוט בעברית של שבוע אחד, יום אחרי יום.
import { bandOf, fmtDuration, fmtInt, fmtKm, sportLabel } from './band';
import { addDays, dayKey, fmtDate, fmtKg, weekdayOf } from './dates';
import type { AppData } from './db';
import { MEALS, MEAL_LABEL, SIDE_LABEL, WEEKDAYS, type DayKey } from './types';
import { fmtLiters, waterByDay } from './water';

const LEVEL = { 1: 'קל', 2: 'בינוני', 3: 'חזק' } as const;
const NONE = 'לא נרשם';
const num = (n: number) => (Number.isInteger(n) ? fmtInt(n) : n.toLocaleString('he-IL', { maximumFractionDigits: 1 }));

function dayBlock(data: AppData, day: DayKey, water: Map<DayKey, number>): string[] {
  const lines = [`יום ${WEEKDAYS[weekdayOf(day)]} ${fmtDate(day)}`];
  const w = data.weights.find((x) => x.date === day);
  lines.push(`משקל: ${w ? `${fmtKg(w.kg)} ק"ג` : NONE}`);
  const ml = water.get(day);
  lines.push(`מים: ${ml ? `${fmtLiters(ml)} ליטר` : NONE}`);

  const foods = data.foods.filter((f) => f.date === day);
  if (!foods.length) lines.push(`ארוחות: ${NONE}`);
  else {
    lines.push('ארוחות:');
    for (const meal of MEALS) {
      const items = foods.filter((f) => f.meal === meal);
      if (!items.length) continue;
      const list = items.map((f) => `${f.name} (${num(f.amount)} ${f.unit}, ${num(f.kcal)} קק"ל, ${num(f.protein)} ג' חלבון)`).join('; ');
      lines.push(`  ${MEAL_LABEL[meal]}: ${list}`);
    }
    const kcal = Math.round(foods.reduce((s, f) => s + f.kcal, 0));
    const protein = Math.round(foods.reduce((s, f) => s + f.protein, 0) * 10) / 10;
    lines.push(`  סה"כ: ${num(kcal)} קק"ל, ${num(protein)} ג' חלבון`);
  }

  const inj = data.injections.filter((i) => dayKey(new Date(i.at)) === day).sort((a, b) => a.at - b.at);
  lines.push(`זריקה: ${inj.length ? inj.map((i) => `${i.doseMg} מ"ג, צד ${SIDE_LABEL[i.side]}`).join('; ') : 'לא'}`);

  const feel = data.feelings.filter((f) => dayKey(new Date(f.at)) === day).sort((a, b) => a.at - b.at);
  lines.push(
    `הרגשה: ${
      feel.length
        ? feel.map((f) => `${f.tags.join(', ')} (${LEVEL[f.level]})${f.note ? ` — ${f.note.replace(/\s+/g, ' ')}` : ''}`).join('; ')
        : NONE
    }`,
  );

  const b = bandOf(data.band, day);
  lines.push(`צעדים: ${b?.steps != null ? fmtInt(b.steps) : 'אין נתון'}`);
  lines.push(`שינה: ${b?.sleep ? `${fmtDuration(b.sleep.minutes)}${b.sleep.score != null ? ` (ציון ${b.sleep.score})` : ''}` : 'אין נתון'}`);
  lines.push(`דופק ממוצע: ${b?.hr?.avg != null ? b.hr.avg : 'אין נתון'}`);
  lines.push(`דופק מנוחה: ${b?.hr?.resting != null ? b.hr.resting : 'אין נתון'}`);
  lines.push(
    `אימונים: ${
      b?.workouts.length
        ? b.workouts
            .map((x) => {
              const extra = [
                x.kcal != null ? `${fmtInt(x.kcal)} קק"ל` : null,
                x.avgHr != null ? `דופק ממוצע ${x.avgHr}` : null,
                x.distanceM != null ? fmtKm(x.distanceM) : null,
              ].filter(Boolean);
              return `${sportLabel(x.sport)} ${fmtDuration(x.minutes)}${extra.length ? ` (${extra.join(', ')})` : ''}`;
            })
            .join('; ')
        : 'אין'
    }`,
  );
  return lines;
}

/** טקסט הייצוא לשבוע שמתחיל ב-from (ראשון עד שבת) */
export function weekExport(data: AppData, from: DayKey): string {
  const to = addDays(from, 6);
  const water = waterByDay(data);
  const out = ['מסיבה בתחת שלי — ייצוא לניתוח', `שבוע ${fmtDate(from)}–${fmtDate(to)}`, `יעד מים יומי: ${fmtLiters(data.settings.waterGoalMl)} ליטר`];
  for (let i = 0; i < 7; i++) {
    out.push('');
    out.push(...dayBlock(data, addDays(from, i), water));
  }
  return out.join('\n');
}
