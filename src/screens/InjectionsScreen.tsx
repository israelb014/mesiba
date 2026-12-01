import { useState } from 'react';
import { PencilIcon, TrashIcon } from '../components/Icons';
import { Dialog, Header } from '../components/ui';
import { fmtDate, timeOf } from '../lib/dates';
import { SIDE_LABEL, type Injection } from '../lib/types';
import { useStore } from '../store';

export function InjectionsScreen({
  onBack,
  onEdit,
  onSettings,
}: {
  onBack: () => void;
  onEdit: (i: Injection) => void;
  onSettings: () => void;
}) {
  const { data, actions } = useStore();
  const { injections, settings: s } = data;
  const [del, setDel] = useState<Injection | null>(null);
  const dots = Array.from({ length: Math.max(1, s.dosesPerPen) }, (_, i) => i < s.dosesLeft);
  const lastDose = s.dosesLeft === 1 && s.pensAtHome === 0;

  return (
    <div className="screen">
      <Header title="הזריקות שלי" onGear={onSettings} onBack={onBack} />
      <main className="page">
        <section className="card pen">
          <span className="pen-title">מנות שנותרו בעט</span>
          <div id="pen-left" className="pen-dots" role="img" aria-label={`נותרו ${s.dosesLeft} מתוך ${s.dosesPerPen}`}>
            {dots.map((full, i) => (
              <i key={i} className={full ? 'full' : ''} />
            ))}
          </div>
          <div className="pen-sep" />
          <span className="pen-home">עטים בבית: {s.pensAtHome}</span>
          {lastDose && <span className="pen-warn">נשארה זריקה אחרונה — הגיע הזמן להזמין מרשם</span>}
        </section>
        {injections.length === 0 && <p className="empty">עדיין לא נרשמו זריקות.</p>}
        <ul className="list">
          {injections.map((i) => (
            <li key={i.id} className="item">
              <span className="item-date">
                {fmtDate(i.at)}
                <small>{timeOf(new Date(i.at))}</small>
              </span>
              <span className="item-main">{i.doseMg}</span>
              <span className="item-side">{SIDE_LABEL[i.side]}</span>
              <button id="inj-edit" className="item-btn gold" onClick={() => onEdit(i)} aria-label="עריכה">
                <PencilIcon size={19} />
              </button>
              <button id="inj-del" className="item-btn" onClick={() => setDel(i)} aria-label="מחיקה">
                <TrashIcon size={19} />
              </button>
            </li>
          ))}
        </ul>
      </main>
      {del && (
        <Dialog
          title="למחוק את הזריקה?"
          text={`${fmtDate(del.at)} · ${del.doseMg} מ"ג · ${SIDE_LABEL[del.side]}`}
          confirm="מחיקה"
          danger
          onCancel={() => setDel(null)}
          onConfirm={async () => {
            if (del.id != null) await actions.removeInjection(del.id);
            setDel(null);
          }}
        />
      )}
    </div>
  );
}
