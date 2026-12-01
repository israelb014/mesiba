import { useEffect, useId, useState, type ReactNode } from 'react';

/** טבעת התקדמות קטנה/בינונית באותה שפה של הטבעת הראשית */
export function MiniRing({
  progress,
  size = 64,
  stroke = 8,
  children,
  label,
}: {
  progress: number;
  size?: number;
  stroke?: number;
  children?: ReactNode;
  label?: string;
}) {
  const id = useId();
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const [p, setP] = useState(0);
  useEffect(() => {
    const h = requestAnimationFrame(() => setP(Math.max(0, Math.min(1, progress))));
    return () => cancelAnimationFrame(h);
  }, [progress]);
  return (
    <div className="mring" style={{ width: size, height: size }} role={label ? 'img' : undefined} aria-label={label}>
      <svg viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#FF4D8D" />
            <stop offset="1" stopColor="#FF9A3D" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={stroke} />
        <circle
          className="ring-arc"
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={`url(#${id})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - p)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          opacity={p > 0 ? 1 : 0}
        />
      </svg>
      {children && <div className="mring-in">{children}</div>}
    </div>
  );
}
