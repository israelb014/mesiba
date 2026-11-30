import { diffDays, fmtDayMonth, addDays } from '../lib/dates';
import type { DayKey, Weight } from '../lib/types';

interface Pt {
  x: number;
  y: number;
}

/** עקומה חלקה מונוטונית (Fritsch–Carlson) דרך הנקודות */
export function smoothPath(pts: Pt[]): string {
  const n = pts.length;
  if (n === 0) return '';
  if (n === 1) return `M${pts[0].x},${pts[0].y}`;
  const dx: number[] = [];
  const m: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(pts[i + 1].x - pts[i].x || 1e-6);
    m.push((pts[i + 1].y - pts[i].y) / dx[i]);
  }
  const t: number[] = [m[0]];
  for (let i = 1; i < n - 1; i++) {
    if (m[i - 1] * m[i] <= 0) t.push(0);
    else {
      const w1 = 2 * dx[i] + dx[i - 1];
      const w2 = dx[i] + 2 * dx[i - 1];
      t.push((w1 + w2) / (w1 / m[i - 1] + w2 / m[i]));
    }
  }
  t.push(m[n - 2]);
  let d = `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d += `C${(pts[i].x + h).toFixed(1)},${(pts[i].y + t[i] * h).toFixed(1)} ${(pts[i + 1].x - h).toFixed(1)},${(pts[i + 1].y - t[i + 1] * h).toFixed(1)} ${pts[i + 1].x.toFixed(1)},${pts[i + 1].y.toFixed(1)}`;
  }
  return d;
}

export function Sparkline({ weights, from, to }: { weights: Weight[]; from: DayKey; to: DayKey }) {
  const W = 200;
  const H = 76;
  const data = weights.filter((w) => w.date >= from && w.date <= to);
  if (data.length < 2) {
    return (
      <svg className="spark" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
        <path d={`M6,${H / 2} L${W - 6},${H / 2}`} stroke="rgba(245,197,107,0.3)" strokeWidth="2" strokeDasharray="3 7" strokeLinecap="round" />
        {data.length === 1 && <circle cx={W - 8} cy={H / 2} r="4.5" fill="#F5C56B" />}
      </svg>
    );
  }
  const span = Math.max(1, diffDays(data[0].date, data[data.length - 1].date));
  const min = Math.min(...data.map((d) => d.kg));
  const max = Math.max(...data.map((d) => d.kg));
  const rng = Math.max(0.4, max - min);
  const pts = data.map((d) => ({
    x: 8 + (diffDays(data[0].date, d.date) / span) * (W - 16),
    y: 10 + (1 - (d.kg - min) / rng) * (H - 20),
  }));
  const line = smoothPath(pts);
  const last = pts[pts.length - 1];
  return (
    <svg className="spark" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      <defs>
        <linearGradient id="spark-f" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#F5C56B" stopOpacity="0.28" />
          <stop offset="1" stopColor="#F5C56B" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line}L${last.x},${H}L${pts[0].x},${H}Z`} fill="url(#spark-f)" />
      <path className="draw" d={line} fill="none" stroke="#F5C56B" strokeWidth="2.4" strokeLinecap="round" pathLength={1} />
      <circle cx={last.x} cy={last.y} r="4.5" fill="#F5C56B" />
    </svg>
  );
}

export function WeightChart({
  weights,
  from,
  to,
  goal,
  injectionDays,
}: {
  weights: Weight[];
  from: DayKey;
  to: DayKey;
  goal: number | null;
  injectionDays: DayKey[];
}) {
  const W = 360;
  const H = 250;
  const L = 14;
  const R = 14;
  const T = 16;
  const B = 34;
  const data = weights.filter((w) => w.date >= from && w.date <= to);
  const span = Math.max(1, diffDays(from, to));
  const xOf = (k: DayKey) => L + (diffDays(from, k) / span) * (W - L - R);
  const vals = data.map((d) => d.kg);
  if (goal != null) vals.push(goal);
  const lo = vals.length ? Math.min(...vals) : 0;
  const hi = vals.length ? Math.max(...vals) : 1;
  const pad = Math.max(0.5, (hi - lo) * 0.12);
  const min = lo - pad;
  const max = hi + pad;
  const yOf = (kg: number) => T + (1 - (kg - min) / (max - min)) * (H - T - B);
  const base = H - B;
  const pts = data.map((d) => ({ x: xOf(d.date), y: yOf(d.kg) }));
  const line = smoothPath(pts);
  const ticks = [from, addDays(from, Math.round(span / 2)), to];
  const marks = injectionDays.filter((k) => k >= from && k <= to);

  return (
    <svg
      id="weight-chart"
      className="chart"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={
        data.length
          ? `גרף משקל: ${data.length} שקילות, אחרונה ${data[data.length - 1].kg.toFixed(1)}`
          : 'גרף משקל: אין שקילות'
      }
    >
      <defs>
        <linearGradient id="chart-f" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FF4D8D" stopOpacity="0.62" />
          <stop offset="1" stopColor="#B83A86" stopOpacity="0.1" />
        </linearGradient>
        <linearGradient id="chart-s" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#FF4D8D" />
          <stop offset="1" stopColor="#FF7A9E" />
        </linearGradient>
      </defs>
      <line x1={L} y1={base} x2={W - R} y2={base} stroke="rgba(245,197,107,0.45)" strokeWidth="1" strokeDasharray="2 5" />
      {pts.length >= 2 && (
        <>
          <path className="fade-up" d={`${line}L${pts[pts.length - 1].x},${base}L${pts[0].x},${base}Z`} fill="url(#chart-f)" />
          <path className="draw" d={line} fill="none" stroke="url(#chart-s)" strokeWidth="2.6" strokeLinecap="round" pathLength={1} />
        </>
      )}
      {goal != null && (
        <g>
          <line x1={L} y1={yOf(goal)} x2={W - R} y2={yOf(goal)} stroke="#F5C56B" strokeWidth="1.4" strokeDasharray="5 5" opacity="0.9" />
          <text x={W - R} y={yOf(goal) - 6} className="chart-goal" textAnchor="start">
            יעד {goal.toFixed(1)}
          </text>
        </g>
      )}
      {pts.length === 1 && <circle cx={pts[0].x} cy={pts[0].y} r="5" fill="#FF4D8D" />}
      {pts.length >= 2 && (
        <>
          <circle cx={pts[0].x} cy={pts[0].y} r="5" fill="#FF4D8D" />
          <circle cx={pts[pts.length - 1].x} cy={pts[pts.length - 1].y} r="5" fill="#FF4D8D" />
        </>
      )}
      {pts.length === 0 && (
        <text x={W / 2} y={(T + base) / 2} className="chart-empty" textAnchor="middle">
          עדיין אין שקילות בטווח הזה
        </text>
      )}
      {marks.map((k) => (
        <circle key={k} cx={xOf(k)} cy={base} r="3.6" fill="#F5C56B" />
      ))}
      {ticks.map((k, i) => (
        <text key={i} x={xOf(k)} y={H - 8} className="chart-tick" textAnchor={i === 0 ? 'start' : i === 2 ? 'end' : 'middle'}>
          {fmtDayMonth(k)}
        </text>
      ))}
    </svg>
  );
}
