import { useState } from 'react';
import { Bars, Line } from '../components/Bars';
import { BoltIcon, FlameIcon, MoonIcon, PulseIcon, StepsIcon } from '../components/Icons';
import { Header } from '../components/ui';
import { bandOf, fmtDuration, fmtInt, fmtKm, rechargeLabel, sportLabel } from '../lib/band';
import { addDays, dayKey, fmtDate, fmtDayMonth, timeOf, weekdayOf } from '../lib/dates';
import { WEEKDAYS_SHORT } from '../lib/types';
import { useStore } from '../store';

export const HOW_TO_CONNECT = 'מתחברים מתוך אפליקציית צמיד הזהב: הגדרות ← חיבור למסיבה בתחת שלי';

/**
 * "הגוף שלי": נתוני הצמיד. תצוגה בלבד — בלי יעדים, בלי רצפים ובלי הערות.
 * הדופק המוצג הוא הממוצע היומי; דופק מנוחה חסר ברוב הימים ומופיע רק כמספר נוסף כשהוא קיים.
 */
export function BodyScreen({ onBack }: { onBack: () => void }) {
  const { data, band } = useStore();
  const [span, setSpan] = useState<7 | 30>(7);
  const today = dayKey(new Date());
  const b = bandOf(data.band, today);
  const days = Array.from({ length: span }, (_, i) => addDays(today, i - (span - 1)));
  const labels = days.map((k, i) => (span === 7 ? WEEKDAYS_SHORT[weekdayOf(k)] : (span - 1 - i) % 7 === 3 ? fmtDayMonth(k) : ''));
  const of = (k: string) => bandOf(data.band, k);
  const synced = data.bandMeta.lastPolarSync;
  const empty = data.band.length === 0;

  if (empty) {
    return (
      <div className="screen">
        <Header title="הגוף שלי" onBack={onBack} />
        <main className="page">
          <div className="card body-empty" id="body-empty">
            <PulseIcon size={40} />
            {band.state === 'connected' ? (
              <>
                <b>הצמיד מחובר</b>
                <p>עוד לא הגיעו נתונים. הם יופיעו כאן אחרי הסנכרון הבא.</p>
              </>
            ) : (
              <>
                <b>{band.state === 'revoked' ? 'החיבור לצמיד נותק' : 'הצמיד עוד לא מחובר'}</b>
                <p>{HOW_TO_CONNECT}</p>
              </>
            )}
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="screen">
      <Header title="הגוף שלי" onBack={onBack} />
      <main className="page body-page">
        <p className="set-note center" id="body-updated">
          {synced ? `עודכן לאחרונה: ${fmtDate(new Date(synced).getTime())} ${timeOf(new Date(synced))}` : 'עוד לא ידוע מתי הצמיד עודכן'}
          {band.state !== 'connected' && ' · לא מחובר'}
        </p>

        <div className="list-head">
          <h2>היום</h2>
        </div>
        <div className="body-grid">
          <div className="card body-card" id="body-steps">
            <span>
              <StepsIcon size={18} /> צעדים
            </span>
            <strong>{b?.steps != null ? fmtInt(b.steps) : '—'}</strong>
            <small>{b?.distanceM != null ? fmtKm(b.distanceM) : ' '}</small>
          </div>
          <div className="card body-card" id="body-sleep">
            <span>
              <MoonIcon size={18} /> שינה
            </span>
            <strong>{b?.sleep ? fmtDuration(b.sleep.minutes) : '—'}</strong>
            <small>{b?.sleep?.score != null ? `ציון ${b.sleep.score}` : ' '}</small>
          </div>
          <div className="card body-card" id="body-hr">
            <span>
              <PulseIcon size={18} /> דופק ממוצע
            </span>
            <strong>{b?.hr?.avg != null ? b.hr.avg : '—'}</strong>
            <small>{b?.hr?.resting != null ? `מנוחה ${b.hr.resting}` : ' '}</small>
          </div>
          <div className="card body-card" id="body-recharge">
            <span>
              <BoltIcon size={18} /> טעינה לילית
            </span>
            <strong className="txt">{b?.recharge ? rechargeLabel(b.recharge.status) : '—'}</strong>
            <small> </small>
          </div>
          <div className="card body-card wide" id="body-kcal">
            <span>
              <FlameIcon size={18} /> קלוריות
            </span>
            <strong>{b?.totalKcal != null ? fmtInt(b.totalKcal) : '—'}</strong>
            <small>{b?.activeKcal != null ? `מתוכן ${fmtInt(b.activeKcal)} בפעילות` : ' '}</small>
          </div>
        </div>

        <div className="list-head">
          <h2>אימונים</h2>
        </div>
        {!b?.workouts.length && <p className="empty small">לא נרשם אימון היום.</p>}
        <ul className="list" id="body-workouts">
          {b?.workouts.map((w, i) => (
            <li key={i} className="card workout">
              <b>{sportLabel(w.sport)}</b>
              <span>
                {timeOf(new Date(w.start))} · {fmtDuration(w.minutes)}
                {w.distanceM != null && ` · ${fmtKm(w.distanceM)}`}
                {w.kcal != null && ` · ${fmtInt(w.kcal)} קק"ל`}
                {w.avgHr != null && ` · דופק ${w.avgHr}`}
              </span>
            </li>
          ))}
        </ul>

        <div className="tabs" role="tablist">
          <button id="body-7" role="tab" aria-selected={span === 7} className={span === 7 ? 'on' : ''} onClick={() => setSpan(7)}>
            7 ימים
          </button>
          <button id="body-30" role="tab" aria-selected={span === 30} className={span === 30 ? 'on' : ''} onClick={() => setSpan(30)}>
            30 יום
          </button>
        </div>
        <section className="card bars-card" key={`s${span}`}>
          <h3>צעדים</h3>
          <Bars values={days.map((k) => of(k)?.steps ?? null)} labels={labels} label={`גרף צעדים: ${span} ימים`} />
        </section>
        <section className="card bars-card" key={`z${span}`}>
          <h3>שעות שינה</h3>
          <Bars values={days.map((k) => (of(k)?.sleep ? Math.round((of(k)!.sleep!.minutes / 60) * 10) / 10 : null))} labels={labels} label={`גרף שעות שינה: ${span} ימים`} />
        </section>
        <section className="card bars-card" key={`h${span}`}>
          <h3>דופק ממוצע</h3>
          <Line values={days.map((k) => of(k)?.hr?.avg ?? null)} labels={labels} label={`גרף דופק ממוצע: ${span} ימים`} />
        </section>
      </main>
    </div>
  );
}
