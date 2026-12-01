import { useState } from 'react';
import { BarsIcon, PlusIcon, TrashIcon } from '../components/Icons';
import { Dialog, Header } from '../components/ui';
import { fmtDuration, fmtInt } from '../lib/band';
import { dayKey, diffDays, fmtDate, fmtDayMonth, fmtKg, timeOf } from '../lib/dates';
import { afterInjection, sleepVsWeight } from '../lib/patterns';
import { SIDE_LABEL, type Feeling, type Injection } from '../lib/types';
import { useStore } from '../store';

export const LEVEL_LABEL = { 1: 'קל', 2: 'בינוני', 3: 'חזק' } as const;

export function FeelScreen({ onBack, onAdd, onPatterns }: { onBack: () => void; onAdd: () => void; onPatterns: () => void }) {
  const { data, actions } = useStore();
  const [del, setDel] = useState<Feeling | null>(null);
  return (
    <div className="screen">
      <Header title="איך אני מרגישה" onBack={onBack} />
      <main className="page">
        <div className="set-btns">
          <button id="feel-add" className="btn btn-grad" onClick={onAdd}>
            <PlusIcon size={20} />
            רישום חדש
          </button>
          <button id="feel-patterns" className="btn btn-ghost" onClick={onPatterns}>
            <BarsIcon size={20} />
            דפוסים
          </button>
        </div>
        <div className="list-head">
          <h2>מה רשמתי</h2>
        </div>
        {data.feelings.length === 0 && <p className="empty">עוד לא נרשם כלום. כמה שניות וזה מאחורייך.</p>}
        <ul className="list">
          {data.feelings.map((f) => (
            <li key={f.id} className="card feel-item">
              <div className="feel-top">
                <span className="feel-when">
                  {fmtDate(f.at)} · {timeOf(new Date(f.at))}
                </span>
                {!(f.tags.length === 1 && f.tags[0] === 'מצוין') && <span className="feel-level">{LEVEL_LABEL[f.level]}</span>}
                <button className="item-btn feel-del" onClick={() => setDel(f)} aria-label="מחיקת הרישום">
                  <TrashIcon size={18} />
                </button>
              </div>
              <div className="chips small">
                {f.tags.map((t) => (
                  <span key={t} className="chip-btn on static">
                    {t}
                  </span>
                ))}
              </div>
              {f.note && <p className="feel-note">{f.note}</p>}
            </li>
          ))}
        </ul>
      </main>
      {del && (
        <Dialog
          title="למחוק את הרישום?"
          text={`${fmtDate(del.at)} · ${del.tags.join(', ')}`}
          confirm="מחיקה"
          danger
          onCancel={() => setDel(null)}
          onConfirm={async () => {
            await actions.removeFeeling(del.id!);
            setDel(null);
          }}
        />
      )}
    </div>
  );
}

interface Group {
  label: string;
  entries: number;
  tags: [string, number][];
}

function group(feelings: Feeling[], injections: Injection[], keyOf: (f: Feeling, inj: Injection) => string | null, order: (a: string, b: string) => number): Group[] {
  const sorted = [...injections].sort((a, b) => a.at - b.at);
  const map = new Map<string, { entries: number; tags: Map<string, number> }>();
  for (const f of feelings) {
    let inj: Injection | null = null;
    for (const i of sorted) if (i.at <= f.at || dayKey(new Date(i.at)) === dayKey(new Date(f.at))) inj = i;
    if (!inj) continue;
    const key = keyOf(f, inj);
    if (key == null) continue;
    if (!map.has(key)) map.set(key, { entries: 0, tags: new Map() });
    const g = map.get(key)!;
    g.entries++;
    for (const t of f.tags) g.tags.set(t, (g.tags.get(t) ?? 0) + 1);
  }
  return [...map.entries()]
    .sort((a, b) => order(a[0], b[0]))
    .map(([label, g]) => ({ label, entries: g.entries, tags: [...g.tags.entries()].sort((a, b) => b[1] - a[1]) }));
}

const DAY_LABELS = ['יום הזריקה', 'יום אחרי', 'יומיים אחרי', '3 ימים אחרי', '4 ימים אחרי', '5 ימים אחרי', '6 ימים אחרי'];

/** דפוסים: מה דווח לפי ימים מאז הזריקה, לפי מינון ולפי צד. תצוגה בלבד. */
export function PatternsScreen({ onBack }: { onBack: () => void }) {
  const { data } = useStore();
  const { feelings, injections } = data;
  const since = (f: Feeling, i: Injection) => Math.max(0, diffDays(dayKey(new Date(i.at)), dayKey(new Date(f.at))));
  const sections: { title: string; id: string; groups: Group[] }[] = [
    {
      title: 'לפי ימים מאז הזריקה',
      id: 'pat-days',
      groups: group(feelings, injections, (f, i) => (since(f, i) <= 6 ? DAY_LABELS[since(f, i)] : null), (a, b) => DAY_LABELS.indexOf(a) - DAY_LABELS.indexOf(b)),
    },
    {
      title: 'לפי מינון',
      id: 'pat-dose',
      groups: group(feelings, injections, (_f, i) => `${i.doseMg} מ"ג`, (a, b) => parseFloat(a) - parseFloat(b)),
    },
    {
      title: 'לפי צד',
      id: 'pat-side',
      groups: group(feelings, injections, (_f, i) => `צד ${SIDE_LABEL[i.side]}`, (a, b) => a.localeCompare(b, 'he')),
    },
  ];
  const today = dayKey(new Date());
  const weeks = data.band.length ? sleepVsWeight(data, today) : [];
  const after = data.band.length ? afterInjection(data) : [];
  const any = sections.some((s) => s.groups.length) || weeks.length > 0 || after.length > 0;
  return (
    <div className="screen">
      <Header title="דפוסים" onBack={onBack} />
      <main className="page settings">
        <p className="set-note">כאן רואים רק מה שרשמת, מסודר לפי הזריקות. בלי פרשנות ובלי מסקנות.</p>
        {!any && <p className="empty">כשיהיו רישומי הרגשה אחרי זריקה, הם יופיעו כאן.</p>}
        {sections.map(
          (sec) =>
            sec.groups.length > 0 && (
              <section key={sec.id} id={sec.id} className="card set">
                <h2>{sec.title}</h2>
                {sec.groups.map((g) => (
                  <div key={g.label} className="pat-row">
                    <div className="pat-head">
                      <b>{g.label}</b>
                      <small>{g.entries === 1 ? 'רישום אחד' : `${g.entries} רישומים`}</small>
                    </div>
                    <div className="chips small">
                      {g.tags.map(([t, n]) => (
                        <span key={t} className="chip-btn static">
                          {t}
                          {n > 1 && <i> ×{n}</i>}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </section>
            ),
        )}
        {after.length > 0 && (
          <section id="pat-after" className="card set">
            <h2>צעדים, שינה והרגשה אחרי הזריקה</h2>
            <p className="set-note">ממוצע מהצמיד בכל יום אחרי זריקה, לצד מה שדיווחת באותו יום.</p>
            {after.map((r) => (
              <div key={r.offset} className="pat-row">
                <div className="pat-head">
                  <b>{DAY_LABELS[r.offset]}</b>
                  <small>{r.days ? (r.days === 1 ? 'יום אחד' : `${r.days} ימים`) : ''}</small>
                </div>
                <div className="pat-nums">
                  <span>
                    צעדים <b>{r.steps != null ? fmtInt(r.steps) : '—'}</b>
                  </span>
                  <span>
                    שינה <b>{r.sleepMin != null ? fmtDuration(r.sleepMin) : '—'}</b>
                  </span>
                </div>
                {r.tags.length > 0 && (
                  <div className="chips small">
                    {r.tags.map(([t, n]) => (
                      <span key={t} className="chip-btn static">
                        {t}
                        {n > 1 && <i> ×{n}</i>}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </section>
        )}
        {weeks.length > 0 && (
          <section id="pat-sleep" className="card set">
            <h2>שינה ושינוי משקל, שבוע אחרי שבוע</h2>
            <p className="set-note">שעות שינה ממוצעות בלילה, ולידן השינוי במשקל באותו שבוע.</p>
            {weeks.map((w) => (
              <div key={w.from} className="pat-row">
                <div className="pat-head">
                  <b>
                    {fmtDayMonth(w.from)}–{fmtDayMonth(w.to)}
                  </b>
                </div>
                <div className="pat-nums">
                  <span>
                    שינה <b>{w.sleepMin != null ? fmtDuration(w.sleepMin) : '—'}</b>
                  </span>
                  <span>
                    משקל{' '}
                    <b>{w.weightChange == null ? '—' : Math.abs(w.weightChange) < 0.05 ? 'בלי שינוי' : `${w.weightChange < 0 ? 'ירידה של' : 'עלייה של'} ${fmtKg(Math.abs(w.weightChange))} ק"ג`}</b>
                  </span>
                </div>
              </div>
            ))}
          </section>
        )}
      </main>
    </div>
  );
}
