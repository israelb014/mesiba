/** גרף עמודות קטן ב-SVG (7 ימים של מים) עם קו יעד */
export function Bars({
  values,
  labels,
  goal,
  label,
}: {
  values: number[];
  labels: string[];
  goal: number;
  label: string;
}) {
  const W = 320;
  const H = 150;
  const top = 12;
  const bottom = 26;
  const max = Math.max(goal * 1.15, ...values, 1);
  const n = values.length;
  const slot = W / n;
  const bw = Math.min(26, slot * 0.56);
  const y = (v: number) => top + (H - top - bottom) * (1 - v / max);
  return (
    <svg className="bars" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      <defs>
        <linearGradient id="bars-g" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#FF4D8D" />
          <stop offset="1" stopColor="#FF9A3D" />
        </linearGradient>
      </defs>
      <line x1="0" x2={W} y1={y(goal)} y2={y(goal)} stroke="#F5C56B" strokeWidth="1.5" strokeDasharray="4 6" opacity="0.7" />
      {values.map((v, i) => {
        const x = W - (i + 0.5) * slot - bw / 2; // RTL: היום הראשון מימין
        const h = Math.max(v > 0 ? 4 : 0, H - bottom - y(v));
        return (
          <g key={i}>
            <rect x={x} y={top} width={bw} height={H - top - bottom} rx={bw / 2} fill="rgba(255,255,255,0.05)" />
            {v > 0 && (
              <rect className="bar-fill" x={x} y={H - bottom - h} width={bw} height={h} rx={Math.min(bw / 2, h / 2)} fill={v >= goal ? 'url(#bars-g)' : 'rgba(255,154,61,0.55)'} style={{ animationDelay: `${i * 40}ms` }} />
            )}
            <text x={x + bw / 2} y={H - 7} textAnchor="middle" className="bars-tick">
              {labels[i]}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
