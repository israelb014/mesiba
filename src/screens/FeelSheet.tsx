import { useState } from 'react';
import { Sheet } from '../components/ui';
import { FEEL_TAGS } from '../lib/types';
import { useStore } from '../store';

const LEVELS = [
  { v: 1 as const, l: 'קל' },
  { v: 2 as const, l: 'בינוני' },
  { v: 3 as const, l: 'חזק' },
];

/** רישום מהיר של הרגשה: צ'יפים לבחירה מרובה, עוצמה והערה */
export function FeelSheet({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const { actions } = useStore();
  const [tags, setTags] = useState<string[]>([]);
  const [level, setLevel] = useState<1 | 2 | 3>(2);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const toggle = (t: string) => setTags((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t]));
  const onlyGreat = tags.length === 1 && tags[0] === 'מצוין';

  const save = async () => {
    if (!tags.length || busy) return;
    setBusy(true);
    const text = note.trim();
    await actions.saveFeeling({ at: Date.now(), tags, level, ...(text ? { note: text.slice(0, 500) } : {}) });
    onSaved();
  };

  return (
    <Sheet title="איך אני מרגישה" onClose={onClose}>
      <div className="sheet-body">
        <div className="chips" role="group" aria-label="מה מרגישים">
          {FEEL_TAGS.map((t) => (
            <button key={t} className={`chip-btn${tags.includes(t) ? ' on' : ''}`} aria-pressed={tags.includes(t)} onClick={() => toggle(t)}>
              {t}
            </button>
          ))}
        </div>
        {!onlyGreat && (
          <>
            <p className="field-label">עוצמה</p>
            <div className="seg seg3" role="radiogroup" aria-label="עוצמה">
              {LEVELS.map((x) => (
                <button key={x.v} id={`feel-level-${x.v}`} role="radio" aria-checked={level === x.v} className={level === x.v ? 'on' : ''} onClick={() => setLevel(x.v)}>
                  {x.l}
                </button>
              ))}
            </div>
          </>
        )}
        <textarea
          id="feel-note"
          className="note-in"
          aria-label="הערה"
          placeholder="הערה (לא חובה)"
          maxLength={500}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>
      <div className="sheet-foot">
        <button id="sheet-save" className="btn btn-grad btn-xl" onClick={save} disabled={!tags.length || busy}>
          שמור
        </button>
      </div>
    </Sheet>
  );
}
