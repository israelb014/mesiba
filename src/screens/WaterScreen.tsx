import { useState } from 'react';
import { Bars } from '../components/Bars';
import { BottleIcon, CupIcon, FlameIcon, PlusIcon, TrashIcon } from '../components/Icons';
import { MiniRing } from '../components/MiniRing';
import { Header } from '../components/ui';
import { addDays, dayKey, timeOf, weekdayOf } from '../lib/dates';
import { isDrink } from '../lib/fluids';
import { allStreaks } from '../lib/streaks';
import { WEEKDAYS_SHORT } from '../lib/types';
import { fmtLiters, waterByDay } from '../lib/water';
import { useStore } from '../store';

const KIND_LABEL = { bottle: 'בקבוק', cup: 'כוס', free: 'מים' } as const;

export function WaterScreen({ onBack, onOtherDrink }: { onBack: () => void; onOtherDrink: () => void }) {
  const { data, rest, actions } = useStore();
  const s = data.settings;
  const today = dayKey(new Date());
  const [free, setFree] = useState('');
  const byDay = waterByDay(data);
  const total = byDay.get(today) ?? 0;
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const streak = allStreaks(data, today, rest).water;

  const rows = [
    ...data.drinks
      .filter((d) => dayKey(new Date(d.at)) === today)
      .map((d) => ({ key: `d${d.id}`, at: d.at, label: KIND_LABEL[d.kind], ml: d.ml, del: () => actions.removeDrink(d.id!) })),
    ...data.foods
      .filter((f) => f.date === today && isDrink(f))
      .map((f) => ({ key: `f${f.id}`, at: f.at, label: f.name, ml: Math.round(f.grams), del: () => actions.removeFood(f.id!) })),
  ].sort((a, b) => b.at - a.at);

  const freeMl = parseInt(free, 10);
  const addFree = async () => {
    if (!(freeMl > 0 && freeMl <= 3000)) return;
    (document.activeElement as HTMLElement | null)?.blur(); // סוגר את המקלדת
    await actions.addDrink(freeMl, 'free');
    setFree('');
  };

  return (
    <div className="screen">
      <Header title="מים" onBack={onBack} />
      <main className="page water-page">
        <div className="big-ring">
          <MiniRing progress={total / s.waterGoalMl} size={236} stroke={22} label={`שתית ${fmtLiters(total)} מתוך ${fmtLiters(s.waterGoalMl)} ליטר`}>
            <span className="ring-big" id="water-total">
              {fmtLiters(total)}
            </span>
            <span className="ring-sub">מתוך {fmtLiters(s.waterGoalMl)} ליטר</span>
          </MiniRing>
        </div>

        <div className="quick-row">
          <button id="water-bottle" className="card quick-big" onClick={() => actions.addDrink(s.bottleMl, 'bottle')}>
            <BottleIcon size={26} />
            <b>בקבוק</b>
            <small>{s.bottleMl} מ"ל</small>
          </button>
          <button id="water-cup" className="card quick-big" onClick={() => actions.addDrink(s.cupMl, 'cup')}>
            <CupIcon size={26} />
            <b>כוס</b>
            <small>{s.cupMl} מ"ל</small>
          </button>
        </div>

        <div className="card free-row">
          <input
            id="water-free"
            className="num-in"
            inputMode="numeric"
            aria-label='כמות חופשית במ"ל'
            placeholder='מ"ל'
            value={free}
            onChange={(e) => setFree(e.target.value.replace(/\D/g, '').slice(0, 4))}
            onKeyDown={(e) => e.key === 'Enter' && void addFree()}
          />
          <span>כמות אחרת</span>
          <button id="water-free-add" className="mini-add" aria-label="הוספת הכמות" disabled={!(freeMl > 0)} onClick={addFree}>
            <PlusIcon size={20} />
          </button>
        </div>
        <button id="water-other" className="link center" onClick={onOtherDrink}>
          שתית משהו אחר? קפה, מיץ, שוקו…
        </button>

        <div className="list-head">
          <h2>השבוע</h2>
          <span className="streak-pill" id="water-streak">
            <FlameIcon size={16} />
            {streak.current > 0 ? `רצף של ${streak.current} ${streak.current === 1 ? 'יום' : 'ימים'}` : 'עוד אין רצף'}
          </span>
        </div>
        <div className="card bars-card">
          <Bars
            values={days.map((k) => byDay.get(k) ?? 0)}
            labels={days.map((k) => WEEKDAYS_SHORT[weekdayOf(k)])}
            goal={s.waterGoalMl}
            label={`גרף מים: 7 ימים, היום ${fmtLiters(total)} ליטר`}
          />
        </div>

        <div className="list-head">
          <h2>היום</h2>
        </div>
        {rows.length === 0 && <p className="empty">עוד לא נרשמה שתייה היום.</p>}
        <ul className="list">
          {rows.map((r) => (
            <li key={r.key} className="item">
              <span className="item-date">{timeOf(new Date(r.at))}</span>
              <span className="item-side wide">{r.label}</span>
              <span className="item-main sm">{r.ml}</span>
              <button className="item-btn water-del" onClick={() => void r.del()} aria-label={`מחיקת ${r.label} ${r.ml}`}>
                <TrashIcon size={19} />
              </button>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
