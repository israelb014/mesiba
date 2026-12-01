import { useId } from 'react';

/** גרף עמודות ב-SVG. עם goal מצויר קו יעד ועמודות שמתחתיו בהירות יותר; בלי goal כל העמודות זהות. */
export function Bars({
  values,
  labels,
  goal,
  label,
}: {
  values: (number | null)[];
  labels: string[];
  goal?: number;
  label: string;
}) {
  const id = useId();
  const W = 320;
  const H = 150;
  const top = 12;
  const bottom = 26;
  const nums = values.map((v) => v ?? 0);
  const max = Math.max((goal ?? 0) * 1.15, ...nums, 1);
  const n = values.length;
  const slot = W / n;
  const bw = Math.min(26, slot * 0.62);
  const y = (v: number) => top + (H - top - bottom) * (1 - v / max);
  return (
    <svg className="bars" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      <defs>
        <linearGradient id={id} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#FF4D8D" />
          <stop offset="1" stopColor="#FF9A3D" />
        </linearGradient>
      </defs>
      {goal != null && <line x1="0" x2={W} y1={y(goal)} y2={y(goal)} stroke="#F5C56B" strokeWidth="1.5" strokeDasharray="4 6" opacity="0.7" />}
      {nums.map((v, i) => {
        const x = W - (i + 0.5) * slot - bw / 2; // RTL: היום הראשון מימין
        const h = Math.max(v > 0 ? 4 : 0, H - bottom - y(v));
        return (
          <g key={i}>
            <rect x={x} y={top} width={bw} height={H - top - bottom} rx={bw / 2} fill="rgba(255,255,255,0.05)" />
            {v > 0 && (
              <rect
                className="bar-fill"
                x={x}
                y={H - bottom - h}
                width={bw}
                height={h}
                rx={Math.min(bw / 2, h / 2)}
                fill={goal == null || v >= goal ? `url(#${id})` : 'rgba(255,154,61,0.55)'}
                style={{ animationDelay: `${Math.min(i, 12) * 30}ms` }}
              />
            )}
            {labels[i] && (
              <text x={x + bw / 2} y={H - 7} textAnchor="middle" className="bars-tick">
                {labels[i]}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

/** גרף קו פשוט ב-SVG (דופק מנוחה). ימים בלי נתון מדולגים. */
export function Line({ values, labels, label }: { values: (number | null)[]; labels: string[]; label: string }) {
  const id = useId();
  const W = 320;
  const H = 150;
  const top = 16;
  const bottom = 26;
  const pad = 14;
  const have = values.filter((v): v is number => v != null);
  const lo = have.length ? Math.min(...have) - 2 : 0;
  const hi = have.length ? Math.max(...have) + 2 : 1;
  const n = values.length;
  const x = (i: number) => W - pad - (n > 1 ? ((W - pad * 2) * i) / (n - 1) : 0); // RTL
  const y = (v: number) => top + (H - top - bottom) * (1 - (v - lo) / Math.max(1, hi - lo));
  const pts = values.map((v, i) => (v == null ? null : { x: x(i), y: y(v), v })).filter((p): p is { x: number; y: number; v: number } => !!p);
  return (
    <svg className="bars" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      <defs>
        <linearGradient id={id} x1="1" y1="0" x2="0" y2="0">
          <stop offset="0" stopColor="#FF4D8D" />
          <stop offset="1" stopColor="#FF9A3D" />
        </linearGradient>
      </defs>
      {pts.length > 1 && <polyline className="draw" pathLength={1} points={pts.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke={`url(#${id})`} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />}
      {pts.length <= 14 && pts.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r="4.5" fill="#1a0f1f" stroke="#F5C56B" strokeWidth="2.5" />)}
      {pts.length > 0 && (
        <>
          <text x={W - 2} y={top - 4} textAnchor="start" className="bars-tick">
            {Math.round(hi - 2)}
          </text>
          <text x={W - 2} y={H - bottom + 2} textAnchor="start" className="bars-tick">
            {Math.round(lo + 2)}
          </text>
        </>
      )}
      {labels.map((l, i) =>
        l ? (
          <text key={i} x={x(i)} y={H - 7} textAnchor="middle" className="bars-tick">
            {l}
          </text>
        ) : null,
      )}
    </svg>
  );
}
