import { App as CapApp } from '@capacitor/app';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Confetti } from './components/Confetti';
import { Dialog } from './components/ui';
import { badgeById } from './lib/badges';
import { handleBack } from './lib/back';
import { dayKey } from './lib/dates';
import { installApk, isNative, onNativeRoute } from './lib/native';
import { initNotifications } from './lib/notifications';
import type { SummaryKind } from './lib/summary';
import { MEALS, type DayKey, type Injection, type Meal, type Weight } from './lib/types';
import { checkUpdate, type UpdateInfo } from './lib/update';
import { BadgeIcon, BadgesScreen } from './screens/BadgesScreen';
import { BodyScreen } from './screens/BodyScreen';
import { FeelScreen, PatternsScreen } from './screens/FeelScreen';
import { FeelSheet } from './screens/FeelSheet';
import { FoodFlow } from './screens/FoodFlow';
import { FoodScreen, mealNow } from './screens/FoodScreen';
import { Home } from './screens/Home';
import { SummaryScreen } from './screens/SummaryScreen';
import { WaterScreen } from './screens/WaterScreen';
import { InjectSheet } from './screens/InjectSheet';
import { InjectionsScreen } from './screens/InjectionsScreen';
import { Onboarding } from './screens/Onboarding';
import { SettingsScreen } from './screens/SettingsScreen';
import { WeighSheet } from './screens/WeighSheet';
import { WeightScreen } from './screens/WeightScreen';
import { useStore } from './store';

type Screen = 'home' | 'weight' | 'injections' | 'settings' | 'water' | 'food' | 'feel' | 'patterns' | 'badges' | 'summary' | 'body';
type SheetState =
  | null
  | { type: 'inject'; edit?: Injection }
  | { type: 'weigh'; edit?: Weight }
  | { type: 'feel' }
  | { type: 'food'; date: DayKey; meal: Meal };

const DAY = 86400000;

export function App() {
  const { data, actions, newBadges } = useStore();
  const [stack, setStack] = useState<Screen[]>(['home']);
  const [sumTab, setSumTab] = useState<SummaryKind>('daily');
  const [sheet, setSheet] = useState<SheetState>(null);
  const [burst, setBurst] = useState(0);
  const [now, setNow] = useState(() => new Date());
  const [toastText, setToastText] = useState<string | null>(null);
  const [update, setUpdate] = useState<UpdateInfo | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const screen = stack[stack.length - 1];
  const onboarded = data.settings.onboarded;

  const toast = useCallback((t: string) => {
    setToastText(t);
    window.setTimeout(() => setToastText((c) => (c === t ? null : c)), 4000);
  }, []);
  const push = (s: Screen) => setStack((st) => (st[st.length - 1] === s ? st : [...st, s]));
  const pop = useCallback(() => setStack((st) => (console.log('[diag] pop', st.join('>')), st.length > 1 ? st.slice(0, -1) : st)), []);

  // כפתור "הזרקתי" מההתראה פותח ישר את חלון האישור
  const pendingInject = useRef(false);
  const [injectSignal, setInjectSignal] = useState(0);
  const pendingRoute = useRef<string | null>(null);
  useEffect(() => {
    const route = (r: string) => {
      pendingRoute.current = r;
      setInjectSignal((n) => n + 1);
    };
    initNotifications(() => {
      pendingInject.current = true;
      setInjectSignal((n) => n + 1);
    }, route);
    onNativeRoute(route);
  }, []);
  useEffect(() => {
    if (pendingInject.current && onboarded) {
      pendingInject.current = false;
      setStack(['home']);
      setSheet({ type: 'inject' });
    }
    // לחיצה על התראה אחרת מנווטת למסך שלה
    const r = pendingRoute.current;
    if (r && onboarded) {
      pendingRoute.current = null;
      const [name, arg] = r.split(':');
      setSheet(null);
      if (name === 'water') setStack(['home', 'water']);
      else if (name === 'body') setStack(['home', 'body']);
      else if (name === 'food') {
        setStack(['home', 'food']);
        if (MEALS.includes(arg as Meal)) setSheet({ type: 'food', date: dayKey(new Date()), meal: arg as Meal });
      } else if (name === 'summary') {
        setSumTab(arg === 'weekly' || arg === 'monthly' ? arg : 'daily');
        setStack(['home', 'summary']);
      }
    }
  }, [injectSignal, onboarded]);

  // תג חדש: קונפטי וחלון קטן
  const shownBadges = useRef(0);
  useEffect(() => {
    if (newBadges.length > shownBadges.current) setBurst((b) => b + 1);
    shownBadges.current = newBadges.length;
  }, [newBadges]);

  // רענון השעה ותזמון מחדש בכל חזרה לאפליקציה
  useEffect(() => {
    const tick = () => setNow(new Date());
    const id = window.setInterval(tick, 60000);
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        tick();
        actions.resync();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    const resume = isNative ? CapApp.addListener('resume', onVis) : null;
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
      void resume?.then((h) => h.remove());
    };
  }, [actions]);

  // כפתור חזרה של אנדרואיד
  const back = useRef<() => void>(() => {});
  back.current = () => {
    if (update && progress == null) setUpdate(null);
    else if (newBadges.length) actions.clearNewBadges();
    else if (handleBack()) return;
    else if (sheet) setSheet(null);
    else if (stack.length > 1) pop();
    else void CapApp.minimizeApp();
  };
  useEffect(() => {
    if (!isNative) return;
    const h = CapApp.addListener('backButton', () => back.current());
    return () => {
      void h.then((x) => x.remove());
    };
  }, []);

  // בדיקת עדכון — בכל פתיחה, פעם ביום לכל היותר
  const metaRef = useRef(data.meta);
  metaRef.current = data.meta;
  const checking = useRef(false);
  const autoCheck = useCallback(() => {
    if (checking.current || Date.now() - metaRef.current.lastUpdateCheck < DAY) return;
    checking.current = true;
    checkUpdate()
      .then(async (u) => {
        await actions.updateMeta({ lastUpdateCheck: Date.now() });
        if (u) setUpdate(u);
      })
      .catch(() => {})
      .finally(() => {
        checking.current = false;
      });
  }, [actions]);
  useEffect(() => {
    if (!onboarded) return;
    autoCheck();
    const onVis = () => document.visibilityState === 'visible' && autoCheck();
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [onboarded, autoCheck]);

  const manualCheck = async (): Promise<'none' | 'found' | 'error'> => {
    try {
      const u = await checkUpdate();
      await actions.updateMeta({ lastUpdateCheck: Date.now() });
      if (!u) return 'none';
      setUpdate(u);
      return 'found';
    } catch {
      return 'error';
    }
  };

  const doInstall = async () => {
    if (!update || progress != null) return;
    setProgress(0);
    try {
      await installApk(update.url, setProgress);
      setUpdate(null);
    } catch {
      toast('ההורדה נכשלה, אפשר לנסות שוב');
    }
    setProgress(null);
  };

  if (!onboarded) return <Onboarding />;

  return (
    <>
      <div className="stage" key={screen} inert={sheet != null || update != null || newBadges.length > 0}>
        {screen === 'home' && (
          <Home now={now} onInject={() => setSheet({ type: 'inject' })} onWeigh={() => setSheet({ type: 'weigh' })} onFeel={() => setSheet({ type: 'feel' })} open={push} />
        )}
        {screen === 'water' && <WaterScreen onBack={pop} onOtherDrink={() => setSheet({ type: 'food', date: dayKey(new Date()), meal: mealNow() })} />}
        {screen === 'food' && <FoodScreen onBack={pop} onAdd={(date, meal) => setSheet({ type: 'food', date, meal })} toast={toast} />}
        {screen === 'feel' && <FeelScreen onBack={pop} onAdd={() => setSheet({ type: 'feel' })} onPatterns={() => push('patterns')} />}
        {screen === 'patterns' && <PatternsScreen onBack={pop} />}
        {screen === 'badges' && <BadgesScreen onBack={pop} />}
        {screen === 'body' && <BodyScreen onBack={pop} />}
        {screen === 'summary' && <SummaryScreen onBack={pop} initial={sumTab} toast={toast} />}
        {screen === 'weight' && (
          <WeightScreen onBack={pop} onEdit={(w) => setSheet({ type: 'weigh', edit: w })} onAdd={() => setSheet({ type: 'weigh' })} />
        )}
        {screen === 'injections' && (
          <InjectionsScreen onBack={pop} onEdit={(i) => setSheet({ type: 'inject', edit: i })} onSettings={() => push('settings')} />
        )}
        {screen === 'settings' && <SettingsScreen onBack={pop} onCheckUpdate={manualCheck} toast={toast} />}
      </div>

      {sheet?.type === 'inject' && (
        <InjectSheet
          edit={sheet.edit}
          onClose={() => setSheet(null)}
          onSaved={(isNew) => {
            setSheet(null);
            setNow(new Date());
            if (isNew) setBurst((b) => b + 1);
          }}
        />
      )}
      {sheet?.type === 'weigh' && (
        <WeighSheet
          edit={sheet.edit}
          onClose={() => setSheet(null)}
          onSaved={(record) => {
            setSheet(null);
            if (record) {
              setBurst((b) => b + 1);
              toast('שיא חדש!');
            }
          }}
        />
      )}

      {sheet?.type === 'feel' && (
        <FeelSheet
          onClose={() => setSheet(null)}
          onSaved={() => {
            setSheet(null);
            toast('נרשם');
          }}
        />
      )}
      {sheet?.type === 'food' && <FoodFlow date={sheet.date} meal={sheet.meal} onClose={() => setSheet(null)} toast={toast} />}

      {newBadges.length > 0 && !sheet && (
        <Dialog
          title={newBadges.length === 1 ? 'תג חדש!' : `${newBadges.length} תגים חדשים!`}
          confirm="יש!"
          cancel={null}
          onConfirm={actions.clearNewBadges}
          onCancel={actions.clearNewBadges}
        >
          <ul className="new-badges" id="new-badges">
            {newBadges.map((id) => {
              const b = badgeById(id);
              return (
                b && (
                  <li key={id}>
                    <span className="badge-ic got">
                      <BadgeIcon icon={b.icon} size={26} />
                    </span>
                    <div>
                      <b>{b.name}</b>
                      <small>{b.how}</small>
                    </div>
                  </li>
                )
              );
            })}
          </ul>
        </Dialog>
      )}

      {update && (
        <Dialog
          title="יש גרסה חדשה"
          text={`גרסה ${update.version} מוכנה להתקנה.`}
          confirm={progress != null ? `מוריד… ${progress}%` : 'הורדה והתקנה'}
          cancel={progress != null ? null : 'לא עכשיו'}
          onConfirm={doInstall}
          onCancel={() => progress == null && setUpdate(null)}
        >
          {progress != null && (
            <div className="bar">
              <i style={{ width: `${progress}%` }} />
            </div>
          )}
        </Dialog>
      )}

      {toastText && (
        <div id="toast" className="toast" role="status">
          {toastText}
        </div>
      )}
      <Confetti burst={burst} />
    </>
  );
}
