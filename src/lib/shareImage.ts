import type { Summary } from './summary';

const W = 1080;
const FONT = '"Heebo Variable", Heebo, sans-serif';

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width > max && line) {
        out.push(line);
        line = word;
      } else line = next;
    }
    out.push(line);
  }
  return out;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** מצייר את הסיכום כתמונה מעוצבת (PNG) באותה שפה של האפליקציה */
export async function summaryImage(sum: Summary, quote: string): Promise<string> {
  try {
    await document.fonts?.load(`800 40px ${FONT}`);
  } catch {
    /* ממשיכים עם גופן המערכת */
  }
  const pad = 70;
  const inner = W - pad * 2;
  const measure = document.createElement('canvas').getContext('2d')!;
  measure.font = `700 44px ${FONT}`;
  const rows = sum.lines.map((l) => ({ ...l, wrapped: wrap(measure, l.value, inner - 80) }));
  const rowH = (n: number) => 96 + n * 58;
  const chartH = sum.weights.length >= 2 ? 330 : 0;
  measure.font = `500 38px ${FONT}`;
  const quoteLines = wrap(measure, quote, inner - 40);
  const H = 330 + rows.reduce((s, r) => s + rowH(r.wrapped.length) + 22, 0) + chartH + quoteLines.length * 54 + 190;

  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';

  // רקע סגול כהה עם זוהר רדיאלי
  ctx.fillStyle = '#1A0F1F';
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W / 2, 260, 0, W / 2, 260, 820);
  glow.addColorStop(0, 'rgba(255,77,141,0.36)');
  glow.addColorStop(0.5, 'rgba(150,62,170,0.16)');
  glow.addColorStop(1, 'rgba(26,15,31,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  const grad = ctx.createLinearGradient(pad, 0, W - pad, 0);
  grad.addColorStop(0, '#FF4D8D');
  grad.addColorStop(1, '#FF9A3D');

  ctx.fillStyle = '#FBEFE3';
  ctx.font = `900 76px ${FONT}`;
  ctx.fillText('מסיבה בתחת שלי', W - pad, 150);
  ctx.fillStyle = '#F5C56B';
  ctx.font = `700 46px ${FONT}`;
  ctx.fillText(sum.title, W - pad, 226);
  ctx.fillStyle = grad;
  roundRect(ctx, pad, 262, inner, 8, 4);
  ctx.fill();

  let y = 310;
  for (const r of rows) {
    const h = rowH(r.wrapped.length);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    roundRect(ctx, pad, y, inner, h, 36);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(251,239,227,0.62)';
    ctx.font = `500 34px ${FONT}`;
    ctx.fillText(r.label, W - pad - 40, y + 58);
    ctx.fillStyle = '#FBEFE3';
    ctx.font = `700 44px ${FONT}`;
    r.wrapped.forEach((line, i) => ctx.fillText(line, W - pad - 40, y + 118 + i * 58));
    y += h + 22;
  }

  if (chartH) {
    const ws = sum.weights;
    const min = Math.min(...ws.map((w) => w.kg));
    const max = Math.max(...ws.map((w) => w.kg));
    const span = Math.max(0.5, max - min);
    const x0 = pad + 40;
    const x1 = W - pad - 40;
    const y0 = y + 50;
    const y1 = y + chartH - 60;
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    roundRect(ctx, pad, y, inner, chartH - 22, 36);
    ctx.fill();
    ctx.strokeStyle = grad;
    ctx.lineWidth = 8;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ws.forEach((w, i) => {
      // ציר זמן משמאל לימין, כמו בגרף שבאפליקציה
      const px = x0 + ((x1 - x0) * i) / (ws.length - 1);
      const py = y0 + (y1 - y0) * (1 - (w.kg - min) / span);
      if (i) ctx.lineTo(px, py);
      else ctx.moveTo(px, py);
    });
    ctx.stroke();
    y += chartH;
  }

  ctx.fillStyle = 'rgba(251,239,227,0.8)';
  ctx.font = `500 38px ${FONT}`;
  ctx.textAlign = 'center';
  quoteLines.forEach((line, i) => ctx.fillText(line, W / 2, y + 70 + i * 54));
  return c.toDataURL('image/png');
}
