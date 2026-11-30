import { useEffect, useState, type ReactNode } from 'react';

export function Ring({
  progress,
  warn,
  children,
}: {
  progress: number;
  warn?: boolean;
  children: ReactNode;
}) {
  const size = 280;
  const stroke = 24;
  const r = (size - stroke) / 2 - 6;
  const c = 2 * Math.PI * r;
  const [p, setP] = useState(0);
  useEffect(() => {
    const id = requestAnimationFrame(() => setP(Math.max(0.03, Math.min(1, progress))));
    return () => cancelAnimationFrame(id);
  }, [progress]);
  return (
    <div className={`ring${warn ? ' ring-warn' : ''}`}>
      <svg viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <defs>
          <linearGradient id="ring-g" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#FF4D8D" />
            <stop offset="1" stopColor="#FF9A3D" />
          </linearGradient>
          <linearGradient id="ring-w" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#FF4D6A" />
            <stop offset="1" stopColor="#FF7A45" />
          </linearGradient>
          <filter id="ring-glow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="9" />
          </filter>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth={stroke} />
        <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
          <circle
            className="ring-arc"
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={warn ? 'url(#ring-w)' : 'url(#ring-g)'}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - p)}
            filter="url(#ring-glow)"
            opacity={0.55}
          />
          <circle
            className="ring-arc"
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={warn ? 'url(#ring-w)' : 'url(#ring-g)'}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - p)}
          />
        </g>
      </svg>
      <div className="ring-in">{children}</div>
    </div>
  );
}
