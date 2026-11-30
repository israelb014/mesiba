import { useEffect, useRef } from 'react';

const COLORS = ['#FF4D8D', '#FF9A3D', '#F5C56B', '#FFD9B8', '#FF7AA8'];

/** קונפטי קצר על canvas. מרונדר כשה-burst משתנה. */
export function Confetti({ burst }: { burst: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!burst) return;
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = (cv.width = window.innerWidth * dpr);
    const H = (cv.height = window.innerHeight * dpr);
    const N = 110;
    const parts = Array.from({ length: N }, (_, i) => {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.9;
      const sp = (7 + Math.random() * 12) * dpr;
      return {
        x: W / 2 + (Math.random() - 0.5) * W * 0.3,
        y: H * 0.42,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        w: (5 + Math.random() * 6) * dpr,
        h: (3 + Math.random() * 4) * dpr,
        rot: Math.random() * 6.28,
        vr: (Math.random() - 0.5) * 0.4,
        c: COLORS[i % COLORS.length],
      };
    });
    const DUR = 1900;
    const t0 = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const el = t - t0;
      ctx.clearRect(0, 0, W, H);
      if (el > DUR) return;
      ctx.globalAlpha = Math.min(1, (DUR - el) / 500);
      for (const p of parts) {
        p.vy += 0.34 * dpr;
        p.vx *= 0.99;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vr;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.c;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.rot * 1.3)) + 1);
        ctx.restore();
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      ctx.clearRect(0, 0, W, H);
    };
  }, [burst]);
  return <canvas ref={ref} className="confetti" aria-hidden="true" />;
}
