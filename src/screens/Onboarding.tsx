import { useState } from 'react';
import { BatteryIcon, BellIcon, CheckIcon, DiscoIcon } from '../components/Icons';
import { NumberValue, PickerValue, SelectValue } from '../components/ui';
import { dayKey, fmtDate } from '../lib/dates';
import { isIgnoringBattery, isNative, requestIgnoreBattery } from '../lib/native';
import { requestNotificationPermission } from '../lib/notifications';
import { WEEKDAYS, type DayKey } from '../lib/types';
import { useStore } from '../store';

export function Onboarding() {
  const { data, actions } = useStore();
  const [step, setStep] = useState<1 | 2>(1);
  const [startKg, setStartKg] = useState<number | null>(data.settings.startKg);
  const [weekday, setWeekday] = useState(data.settings.injWeekday);
  const [last, setLast] = useState<DayKey | null>(null);
  const [notif, setNotif] = useState(false);
  const [battery, setBattery] = useState(false);
  const today = dayKey(new Date());

  const next = async () => {
    setStep(2);
    setNotif(await requestNotificationPermission());
    setBattery(isNative ? await isIgnoringBattery() : false);
  };

  if (step === 1) {
    return (
      <div className="screen onb">
        <div className="onb-hero">
          <DiscoIcon size={104} />
          <h1>מסיבה בתחת שלי</h1>
          <p>שלוש שאלות קצרות ומתחילות.</p>
        </div>
        <div className="card set">
          <div className="row">
            <div className="row-l">
              <span>משקל התחלה</span>
            </div>
            <div className="row-v">
              <NumberValue label="משקל התחלה" value={startKg} decimals={1} min={20} max={400} nullable placeholder="00.0" onChange={setStartKg} />
              <em>ק"ג</em>
            </div>
          </div>
          <div className="row">
            <div className="row-l">
              <span>יום זריקה</span>
            </div>
            <div className="row-v">
              <SelectValue label="יום זריקה" value={weekday} options={WEEKDAYS.map((l, v) => ({ v, l }))} onChange={setWeekday} />
            </div>
          </div>
          <div className="row">
            <div className="row-l">
              <span>הזריקה האחרונה</span>
              <small>לא חובה</small>
            </div>
            <div className="row-v">
              <PickerValue
                type="date"
                label="תאריך הזריקה האחרונה"
                value={last ?? ''}
                max={today}
                display={last ? fmtDate(last) : 'בחירת תאריך'}
                onChange={setLast}
              />
            </div>
          </div>
        </div>
        <div className="onb-foot">
          <button className="btn btn-grad btn-xl" onClick={next}>
            המשך
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="screen onb">
      <div className="onb-hero">
        <h1>שהתזכורות יגיעו בזמן</h1>
        <p>
          סמסונג מרדימה אפליקציות כדי לחסוך בסוללה, ואז תזכורות מתעכבות. שתי הרשאות קטנות פותרות את זה.
        </p>
      </div>
      <div className="card perm">
        <span className="perm-ic">
          <BellIcon size={26} />
        </span>
        <div>
          <strong>התראות</strong>
          <small>תזכורת זריקה, שקילה וגיבוי</small>
        </div>
        {notif ? (
          <span className="perm-ok">
            <CheckIcon size={20} />
          </span>
        ) : (
          <button className="link" onClick={async () => setNotif(await requestNotificationPermission())}>
            אישור
          </button>
        )}
      </div>
      <div className="card perm">
        <span className="perm-ic">
          <BatteryIcon size={26} />
        </span>
        <div>
          <strong>ללא הגבלת סוללה</strong>
          <small>בחלון שייפתח בוחרים "אישור" / "ללא הגבלה"</small>
        </div>
        {battery ? (
          <span className="perm-ok">
            <CheckIcon size={20} />
          </span>
        ) : (
          <button
            className="link"
            onClick={async () => {
              await requestIgnoreBattery();
              const h = async () => {
                if (document.visibilityState !== 'visible') return;
                setBattery(await isIgnoringBattery());
              };
              document.addEventListener('visibilitychange', h);
              setTimeout(h, 1500);
            }}
          >
            פתיחה
          </button>
        )}
      </div>
      <div className="onb-foot">
        <button className="btn btn-grad btn-xl" onClick={() => actions.finishOnboarding({ startKg, weekday, lastInjection: last })}>
          יאללה, מתחילות
        </button>
      </div>
    </div>
  );
}
