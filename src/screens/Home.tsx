import { Sparkline } from '../components/Chart';
import { PlusIcon } from '../components/Icons';
import { Ring } from '../components/Ring';
import { Header } from '../components/ui';
import { addDays, dayKey, fmtDate, fmtKg, weekdayOf } from '../lib/dates';
import { countdown, lastInjectionDay, suggestedSide } from '../lib/logic';
import { SIDE_LABEL, WEEKDAYS } from '../lib/types';
import { useStore } from '../store';

function daysText(n: number): string {
  if (n === 1) return 'יום אחד';
  if (n === 2) return 'יומיים';
  return `${n} ימים`;
}

export function Home({
  now,
  onInject,
  onWeigh,
  onOpenWeight,
  onOpenInjections,
  onSettings,
}: {
  now: Date;
  onInject: () => void;
  onWeigh: () => void;
  onOpenWeight: () => void;
  onOpenInjections: () => void;
  onSettings: () => void;
}) {
  const { data } = useStore();
  const { settings: s, injections, weights, meta } = data;
  const today = dayKey(now);
  const cd = countdown(lastInjectionDay(injections, meta.seedLastInjection), s.injWeekday, today);
  const side = suggestedSide(injections, s);
  const late = cd.days < 0;
  const last = weights.length ? weights[weights.length - 1] : null;
  const current = last?.kg ?? s.startKg;
  const start = s.startKg ?? weights[0]?.kg ?? null;
  const diff = current != null && start != null ? start - current : null;

  return (
    <div className="screen">
      <Header title="מסיבה בתחת שלי" onGear={onSettings} />
      <main className="home">
        <button id="home-ring" className="ring-btn" onClick={onOpenInjections}>
          <Ring progress={cd.days <= 0 ? 1 : cd.progress} warn={late}>
            {cd.days === 0 ? (
              <>
                <span className="ring-big">היום</span>
                <span className="ring-sub">יום זריקה</span>
              </>
            ) : late ? (
              <>
                <span className="ring-top warn">באיחור של</span>
                <span className="ring-big warn">{daysText(-cd.days)}</span>
                <span className="ring-sub">
                  יום {WEEKDAYS[weekdayOf(cd.next)]} · {fmtDate(cd.next)}
                </span>
              </>
            ) : (
              <>
                <span className="ring-top">עוד</span>
                <span className="ring-big">{daysText(cd.days)}</span>
                <span className="ring-sub">לזריקה · יום {WEEKDAYS[weekdayOf(cd.next)]}</span>
              </>
            )}
          </Ring>
        </button>

        <p className="dose-line">
          {s.doseMg} מ"ג <i>·</i> צד {SIDE_LABEL[side]}
        </p>

        <button id="home-inject" className="btn btn-grad btn-xl" onClick={onInject}>
          הזרקתי
        </button>

        <section id="home-weight" className="card wcard" onClick={onOpenWeight}>
          <div className="wcard-top">
            <div className="wcard-num">
              <strong>{current != null ? fmtKg(current) : '—'}</strong>
              <span>ק"ג</span>
            </div>
            {diff != null && Math.abs(diff) >= 0.05 && (
              <span className="chip">
                {diff > 0 ? 'ירדת' : 'עלית'} {fmtKg(Math.abs(diff))} ק"ג
              </span>
            )}
          </div>
          <div className="wcard-bottom">
            <Sparkline weights={weights} from={addDays(today, -30)} to={today} />
            <button
              id="home-fab"
              className="fab"
              aria-label="שקילה חדשה"
              onClick={(e) => {
                e.stopPropagation();
                onWeigh();
              }}
            >
              <PlusIcon size={26} />
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}
