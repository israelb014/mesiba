import { useState } from 'react';
import { MinusIcon, PlusIcon } from '../components/Icons';
import { PickerValue, Sheet, dateLabel } from '../components/ui';
import { dayKey, fmtKg } from '../lib/dates';
import type { Weight } from '../lib/types';
import { useStore } from '../store';

const clamp = (n: number) => Math.min(400, Math.max(20, Math.round(n * 10) / 10));

export function WeighSheet({
  edit,
  onClose,
  onSaved,
}: {
  edit?: Weight;
  onClose: () => void;
  onSaved: (record: boolean) => void;
}) {
  const { data, actions } = useStore();
  const { weights, settings } = data;
  const today = dayKey(new Date());
  const [date, setDate] = useState(edit?.date ?? today);
  const prev = [...weights].reverse().find((w) => w.date < date) ?? null;
  const lastKg = weights.length ? weights[weights.length - 1].kg : settings.startKg;
  const [text, setText] = useState(fmtKg(edit?.kg ?? lastKg ?? 70));
  const [busy, setBusy] = useState(false);
  const value = parseFloat(text.replace(',', '.'));
  const valid = Number.isFinite(value) && value >= 20 && value <= 400;
  const bump = (d: number) => setText(fmtKg(clamp((Number.isFinite(value) ? value : 70) + d)));

  const save = async () => {
    if (!valid || busy) return;
    setBusy(true);
    const record = await actions.saveWeight({ date, kg: clamp(value) }, edit?.date);
    onSaved(record && !edit);
  };

  return (
    <Sheet title={edit ? 'עריכת שקילה' : 'כמה היום?'} onClose={onClose}>
      <div className="sheet-body weigh">
        <div className="weigh-row">
          <div className="steps">
            <button id="step-plus-01" onClick={() => bump(0.1)} aria-label="הוסף 0.1">
              <PlusIcon size={22} />
            </button>
            <small>0.1</small>
            <button id="step-minus-01" onClick={() => bump(-0.1)} aria-label="הפחת 0.1">
              <MinusIcon size={22} />
            </button>
          </div>
          <input
            id="weigh-num"
            className="weigh-num"
            aria-label="משקל בקילוגרם"
            inputMode="decimal"
            value={text}
            onChange={(e) => setText(e.target.value.replace(/[^\d.,]/g, '').slice(0, 5))}
            onFocus={(e) => e.target.select()}
            onBlur={() => valid && setText(fmtKg(clamp(value)))}
          />
          <div className="steps">
            <button id="step-plus-1" onClick={() => bump(1)} aria-label="הוסף 1">
              <PlusIcon size={22} />
            </button>
            <small>1</small>
            <button id="step-minus-1" onClick={() => bump(-1)} aria-label="הפחת 1">
              <MinusIcon size={22} />
            </button>
          </div>
        </div>
        <p className="weigh-prev">
          {prev ? (
            <>
              <span>{dateLabel(prev.date)}</span>
              <b>{fmtKg(prev.kg)}</b>
            </>
          ) : (
            'ק"ג'
          )}
        </p>
        <div className="pill-row pill-center">
          <PickerValue id="weigh-date" type="date" label="תאריך" value={date} max={today} display={dateLabel(date)} onChange={setDate} />
        </div>
      </div>
      <div className="sheet-foot">
        <button id="sheet-save" className="btn btn-grad btn-xl" onClick={save} disabled={!valid || busy}>
          שמור
        </button>
      </div>
    </Sheet>
  );
}
