import { Sparkline } from '../components/Chart';
import { BarsIcon, BottleIcon, CupIcon, ForkIcon, HeartIcon, MedalIcon, PlusIcon, PulseIcon } from '../components/Icons';
import { MiniRing } from '../components/MiniRing';
import { Ring } from '../components/Ring';
import { Header } from '../components/ui';
import { addDays, dayKey, diffDays, fmtDate, fmtKg, weekdayOf } from '../lib/dates';
import { countdown, lastInjectionDay, lastInjectionOf, suggestedSide } from '../lib/logic';
import { quoteOf } from '../lib/quotes';
import { SIDE_LABEL, WEEKDAYS } from '../lib/types';
import { fmtLiters, waterOfDay } from '../lib/water';
import { useStore } from '../store';

export type HomeTarget = 'weight' | 'injections' | 'settings' | 'water' | 'food' | 'feel' | 'badges' | 'summary' | 'body';

function daysText(n: number): string {
  if (n === 1) return 'יום אחד';
  if (n === 2) return 'יומיים';
  return `${n} ימים`;
}

export function Home({
  now,
  onInject,
  onWeigh,
  onFeel,
  open,
}: {
  now: Date;
  onInject: () => void;
  onWeigh: () => void;
  onFeel: () => void;
  open: (t: HomeTarget) => void;
}) {
  const { data, actions } = useStore();
  const { settings: s, injections, weights, meta } = data;
  const today = dayKey(now);
  const cd = countdown(lastInjectionDay(injections, meta.seedLastInjection), s.injWeekday, today);
  const side = suggestedSide(injections, s);
  const late = cd.days < 0;
  const last = weights.length ? weights[weights.length - 1] : null;
  const current = last?.kg ?? s.startKg;
  const start = s.startKg ?? weights[0]?.kg ?? null;
  const diff = current != null && start != null ? start - current : null;
  const waterMl = waterOfDay(data, today);

  // ביום הזריקה ובשלושת הימים שאחריה: הזמנה עדינה לרשום איך היא מרגישה
  const lastInj = lastInjectionOf(injections);
  const sinceInj = lastInj ? diffDays(dayKey(new Date(lastInj.at)), today) : null;
  const feltToday = data.feelings.some((f) => dayKey(new Date(f.at)) === today);
  const invite = !feltToday && (cd.days === 0 || (sinceInj != null && sinceInj >= 0 && sinceInj <= 3));

  return (
    <div className="screen">
      <Header title="מסיבה בתחת שלי" onGear={() => open('settings')} />
      <main className="home">
        <p id="home-quote" className="quote">
          {quoteOf(meta.quotePlan, today)}
        </p>

        <button id="home-ring" className="ring-btn" onClick={() => open('injections')}>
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

        {invite && (
          <button id="home-feel-invite" className="invite" onClick={onFeel}>
            <HeartIcon size={18} />
            <span>איך את מרגישה היום? אפשר לרשום בשנייה</span>
          </button>
        )}

        <section id="home-weight" className="card wcard" onClick={() => open('weight')}>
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

        <section id="home-water" className="card water-card" onClick={() => open('water')}>
          <MiniRing progress={waterMl / s.waterGoalMl} size={58} stroke={8} />
          <div className="water-txt">
            <strong id="home-water-total">
              {fmtLiters(waterMl)} / {fmtLiters(s.waterGoalMl)} ליטר
            </strong>
            <span>מים</span>
          </div>
          <div className="water-btns">
            <button
              id="home-bottle"
              className="quick"
              onClick={(e) => {
                e.stopPropagation();
                void actions.addDrink(s.bottleMl, 'bottle');
              }}
            >
              <BottleIcon size={20} />
              בקבוק
            </button>
            <button
              id="home-cup"
              className="quick"
              onClick={(e) => {
                e.stopPropagation();
                void actions.addDrink(s.cupMl, 'cup');
              }}
            >
              <CupIcon size={20} />
              כוס
            </button>
          </div>
        </section>

        <nav className="tiles five" aria-label="עוד">
          <button id="tile-food" className="card tile" onClick={() => open('food')}>
            <ForkIcon size={24} />
            <span>אוכל</span>
          </button>
          <button id="tile-feel" className="card tile" onClick={() => open('feel')}>
            <HeartIcon size={24} />
            <span>איך אני מרגישה</span>
          </button>
          <button id="tile-badges" className="card tile" onClick={() => open('badges')}>
            <MedalIcon size={24} />
            <span>תגים</span>
          </button>
          <button id="tile-summary" className="card tile" onClick={() => open('summary')}>
            <BarsIcon size={24} />
            <span>סיכומים</span>
          </button>
          <button id="tile-body" className="card tile" onClick={() => open('body')}>
            <PulseIcon size={24} />
            <span>הגוף שלי</span>
          </button>
        </nav>
      </main>
    </div>
  );
}
