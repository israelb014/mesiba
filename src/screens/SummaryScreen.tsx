import { useState } from 'react';
import { WeightChart } from '../components/Chart';
import { ChevronIcon, ShareIcon } from '../components/Icons';
import { Header } from '../components/ui';
import { dayKey } from '../lib/dates';
import { shareImage } from '../lib/native';
import { quoteOf } from '../lib/quotes';
import { summaryImage } from '../lib/shareImage';
import { summaryFor, type SummaryKind } from '../lib/summary';
import { useStore } from '../store';

const TABS: { v: SummaryKind; l: string }[] = [
  { v: 'daily', l: 'יומי' },
  { v: 'weekly', l: 'שבועי' },
  { v: 'monthly', l: 'חודשי' },
];

export function SummaryScreen({ onBack, initial, toast }: { onBack: () => void; initial?: SummaryKind; toast: (t: string) => void }) {
  const { data, actions } = useStore();
  const [kind, setKind] = useState<SummaryKind>(initial ?? 'daily');
  const [back, setBack] = useState(0);
  const [busy, setBusy] = useState(false);
  const today = dayKey(new Date());
  const sum = summaryFor(data, kind, back, today);

  const share = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const url = await summaryImage(sum, quoteOf(data.meta.quotePlan, today));
      await shareImage(`mesiba-${sum.kind}-${sum.from}.png`, url, sum.title);
      await actions.countMeta('summaryShares');
    } catch {
      toast('השיתוף לא הצליח');
    }
    setBusy(false);
  };

  return (
    <div className="screen">
      <Header title="סיכומים" onBack={onBack} />
      <main className="page">
        <div className="tabs" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.v}
              id={`sum-tab-${t.v}`}
              role="tab"
              aria-selected={kind === t.v}
              className={kind === t.v ? 'on' : ''}
              onClick={() => {
                setKind(t.v);
                setBack(0);
              }}
            >
              {t.l}
            </button>
          ))}
        </div>
        <div className="day-nav">
          <button id="sum-prev" className="icon-btn" aria-label="הקודם" onClick={() => setBack(back + 1)}>
            <ChevronIcon size={22} style={{ transform: 'scaleX(-1)' }} />
          </button>
          <strong id="sum-title">{sum.title}</strong>
          <button id="sum-next" className="icon-btn" aria-label="הבא" disabled={back === 0} onClick={() => setBack(back - 1)}>
            <ChevronIcon size={22} />
          </button>
        </div>

        <section className="card sum" key={`${kind}-${back}`}>
          {sum.lines.map((l) => (
            <div key={l.label} className="sum-row">
              <span>{l.label}</span>
              <b>{l.value}</b>
            </div>
          ))}
        </section>

        {kind === 'monthly' && (
          <div className="chart-wrap">
            <WeightChart weights={data.weights} from={sum.from} to={sum.to > today ? today : sum.to} goal={data.settings.goalKg} injectionDays={data.injections.map((i) => dayKey(new Date(i.at)))} />
          </div>
        )}

        <button id="sum-share" className="btn btn-grad btn-xl share-btn" onClick={share} disabled={busy}>
          <ShareIcon size={22} />
          שיתוף כתמונה
        </button>
      </main>
    </div>
  );
}
