import { useState } from 'react';
import { WeightChart } from '../components/Chart';
import { PencilIcon, PlusIcon, TrashIcon } from '../components/Icons';
import { Dialog, Header } from '../components/ui';
import { addDays, dayKey, fmtDate, fmtKg } from '../lib/dates';
import type { Weight } from '../lib/types';
import { useStore } from '../store';

type Range = 'month' | 'quarter' | 'all';
const RANGES: { v: Range; l: string }[] = [
  { v: 'month', l: 'חודש' },
  { v: 'quarter', l: '3 חודשים' },
  { v: 'all', l: 'הכול' },
];

export function WeightScreen({
  onBack,
  onEdit,
  onAdd,
}: {
  onBack: () => void;
  onEdit: (w: Weight) => void;
  onAdd: () => void;
}) {
  const { data, actions } = useStore();
  const { weights, settings: s, injections } = data;
  const [range, setRange] = useState<Range>('month');
  const [del, setDel] = useState<Weight | null>(null);
  const today = dayKey(new Date());
  const first = weights[0]?.date ?? today;
  const from =
    range === 'month'
      ? addDays(today, -30)
      : range === 'quarter'
        ? addDays(today, -91)
        : first < addDays(today, -7)
          ? first
          : addDays(today, -7);
  const start = s.startKg ?? weights[0]?.kg ?? null;
  const cur = weights.length ? weights[weights.length - 1].kg : s.startKg;
  const prevOf = (i: number) => (i > 0 ? weights[i - 1].kg : null);

  return (
    <div className="screen">
      <Header title="המשקל שלי" onBack={onBack} />
      <main className="page">
        <div className="tabs" role="tablist">
          {RANGES.map((r) => (
            <button key={r.v} role="tab" aria-selected={range === r.v} className={range === r.v ? 'on' : ''} onClick={() => setRange(r.v)}>
              {r.l}
            </button>
          ))}
        </div>
        <div className="chart-wrap" key={range}>
          <WeightChart
            weights={weights}
            from={from}
            to={today}
            goal={s.goalKg}
            injectionDays={injections.map((i) => dayKey(new Date(i.at)))}
          />
        </div>
        <div className="stats">
          <div className="card stat">
            <span>התחלה</span>
            <strong>{start != null ? fmtKg(start) : '—'}</strong>
          </div>
          <div className="card stat">
            <span>עכשיו</span>
            <strong>{cur != null ? fmtKg(cur) : '—'}</strong>
          </div>
          <div className="card stat">
            <span>יעד</span>
            <strong>{s.goalKg != null ? fmtKg(s.goalKg) : '—'}</strong>
          </div>
        </div>
        <div className="list-head">
          <h2>שקילות</h2>
          <button id="weight-add" className="mini-add" onClick={onAdd} aria-label="שקילה חדשה">
            <PlusIcon size={20} />
          </button>
        </div>
        {weights.length === 0 && <p className="empty">עדיין אין שקילות. הראשונה מחכה לך.</p>}
        <ul className="list">
          {weights
            .map((w, i) => ({ w, prev: prevOf(i) }))
            .reverse()
            .map(({ w, prev }) => {
              const d = prev != null ? w.kg - prev : 0;
              return (
                <li key={w.date} className="item">
                  <span className="item-date">{fmtDate(w.date)}</span>
                  <span className="item-main">{fmtKg(w.kg)}</span>
                  <span className={`item-delta${d < -0.04 ? ' down' : ''}`}>
                    {Math.abs(d) >= 0.05 ? `${d > 0 ? '+' : '−'}${fmtKg(Math.abs(d))}` : ''}
                  </span>
                  <button id="weight-edit" className="item-btn" onClick={() => onEdit(w)} aria-label="עריכה">
                    <PencilIcon size={19} />
                  </button>
                  <button id="weight-del" className="item-btn" onClick={() => setDel(w)} aria-label="מחיקה">
                    <TrashIcon size={19} />
                  </button>
                </li>
              );
            })}
        </ul>
      </main>
      {del && (
        <Dialog
          title="למחוק את השקילה?"
          text={`${fmtDate(del.date)} · ${fmtKg(del.kg)} ק"ג`}
          confirm="מחיקה"
          danger
          onCancel={() => setDel(null)}
          onConfirm={async () => {
            await actions.removeWeight(del.date);
            setDel(null);
          }}
        />
      )}
    </div>
  );
}
