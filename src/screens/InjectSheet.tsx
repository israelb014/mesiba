import { useState } from 'react';
import { PickerValue, SelectValue, Sheet, dateLabel } from '../components/ui';
import { atTime, dayKey, timeOf } from '../lib/dates';
import { suggestedSide } from '../lib/logic';
import { DOSES, type Injection, type Side } from '../lib/types';
import { useStore } from '../store';

export function InjectSheet({
  edit,
  onClose,
  onSaved,
}: {
  edit?: Injection;
  onClose: () => void;
  onSaved: (isNew: boolean) => void;
}) {
  const { data, actions } = useStore();
  const s = data.settings;
  const init = edit ? new Date(edit.at) : new Date();
  const [side, setSide] = useState<Side>(edit?.side ?? suggestedSide(data.injections, s));
  const [dose, setDose] = useState(edit?.doseMg ?? s.doseMg);
  const [date, setDate] = useState(dayKey(init));
  const [time, setTime] = useState(timeOf(init));
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (busy) return;
    setBusy(true);
    await actions.saveInjection({
      id: edit?.id,
      at: atTime(date, time).getTime(),
      doseMg: dose,
      side,
      site: edit?.site ?? s.site,
    });
    onSaved(!edit);
  };

  return (
    <Sheet title={edit ? 'עריכת זריקה' : 'הזרקתי'} onClose={onClose}>
      <div className="sheet-body">
        <div className="seg" role="radiogroup" aria-label="צד">
          {(['right', 'left'] as Side[]).map((v) => (
            <button
              key={v}
              id={`side-${v}`}
              role="radio"
              aria-checked={side === v}
              className={side === v ? 'on' : ''}
              onClick={() => setSide(v)}
            >
              {v === 'left' ? 'שמאל' : 'ימין'}
            </button>
          ))}
        </div>
        <div className="pill-row">
          <span className="pill-l">מינון</span>
          <SelectValue
            id="inject-dose"
            label="מינון"
            value={dose}
            options={DOSES.map((d) => ({ v: d, l: `${d} מ"ג` }))}
            onChange={setDose}
          />
        </div>
        <div className="pill-row">
          <PickerValue
            id="inject-date"
            type="date"
            label="תאריך"
            value={date}
            max={dayKey(new Date())}
            display={dateLabel(date)}
            onChange={setDate}
          />
          <PickerValue id="inject-time" type="time" label="שעה" value={time} display={time} onChange={setTime} />
        </div>
      </div>
      <div className="sheet-foot">
        <button id="sheet-save" className="btn btn-grad btn-xl" onClick={save} disabled={busy}>
          שמור
        </button>
      </div>
    </Sheet>
  );
}
