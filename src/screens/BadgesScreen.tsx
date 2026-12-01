import {
  DropIcon,
  FlagIcon,
  FlameIcon,
  ForkIcon,
  HeartIcon,
  LockIcon,
  NeedleIcon,
  PenIcon,
  ScaleIcon,
  ScanIcon,
  ShareIcon,
  ShieldIcon,
  SmallDiscoIcon,
  StarIcon,
} from '../components/Icons';
import { Header } from '../components/ui';
import { badgeGrid, type Badge } from '../lib/badges';
import { dayKey, fmtDate } from '../lib/dates';
import { STREAK_KINDS, STREAK_LABEL, allStreaks } from '../lib/streaks';
import { useStore } from '../store';

const ICONS: Record<Badge['icon'], typeof StarIcon> = {
  needle: NeedleIcon,
  drop: DropIcon,
  scale: ScaleIcon,
  star: StarIcon,
  pen: PenIcon,
  shield: ShieldIcon,
  fork: ForkIcon,
  heart: HeartIcon,
  share: ShareIcon,
  disco: SmallDiscoIcon,
  scan: ScanIcon,
  flag: FlagIcon,
};

export function BadgeIcon({ icon, size = 30 }: { icon: Badge['icon']; size?: number }) {
  const I = ICONS[icon];
  return <I size={size} />;
}

export function BadgesScreen({ onBack }: { onBack: () => void }) {
  const { data, rest } = useStore();
  const today = dayKey(new Date());
  const streaks = allStreaks(data, today, rest);
  const grid = badgeGrid(data.meta.badges);
  const earned = grid.filter((b) => b.at != null).length;
  return (
    <div className="screen">
      <Header title="תגים" onBack={onBack} />
      <main className="page">
        <div className="list-head">
          <h2>רצפים</h2>
        </div>
        <div className="streaks">
          {STREAK_KINDS.map((k) => (
            <div key={k} id={`streak-${k}`} className={`card streak${streaks[k].current > 0 ? ' on' : ''}`}>
              <FlameIcon size={20} />
              <strong>{streaks[k].current}</strong>
              <span>{STREAK_LABEL[k]}</span>
              <small>שיא: {streaks[k].best}</small>
            </div>
          ))}
        </div>
        <p className="set-note">שבת או חג לא שוברים רצף.</p>

        <div className="list-head">
          <h2>התגים שלי</h2>
          <span className="streak-pill" id="badges-count">
            {earned} מתוך {grid.length}
          </span>
        </div>
        <ul className="badge-grid">
          {grid.map((b) => (
            <li key={b.id} className={`card badge${b.at != null ? ' got' : ''}`} aria-label={`${b.name}${b.at != null ? '' : ' (נעול)'}`}>
              <span className="badge-ic">{b.at != null ? <BadgeIcon icon={b.icon} /> : <LockIcon size={24} />}</span>
              <b>{b.name}</b>
              <small>{b.at != null ? fmtDate(b.at) : b.how}</small>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
