import { useEffect, useState } from 'react';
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

  // חלון הסוללה של המערכת נפתח מעל האפליקציה, אז בודקים שוב עד שההרשאה ניתנה
  useEffect(() => {
    if (step !== 2 || battery || !isNative) return;
    const id = window.setInterval(async () => setBattery(await isIgnoringBattery()), 1000);
    return () => window.clearInterval(id);
  }, [step, battery]);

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
              <NumberValue id="onb-weight" label="משקל התחלה" value={startKg} decimals={1} min={20} max={400} nullable placeholder="00.0" onChange={setStartKg} />
              <em>ק"ג</em>
            </div>
          </div>
          <div className="row">
            <div className="row-l">
              <span>יום זריקה</span>
            </div>
            <div className="row-v">
              <SelectValue id="onb-weekday" label="יום זריקה" value={weekday} options={WEEKDAYS.map((l, v) => ({ v, l }))} onChange={setWeekday} />
            </div>
          </div>
          <div className="row">
            <div className="row-l">
              <span>הזריקה האחרונה</span>
              <small>לא חובה</small>
            </div>
            <div className="row-v">
              <PickerValue
                id="onb-last"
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
          <button id="onb-next" className="btn btn-grad btn-xl" onClick={next}>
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
          <span id="perm-notif-ok" className="perm-ok" role="img" aria-label="התראות מאושרות">
            <CheckIcon size={20} />
          </span>
        ) : (
          <button id="perm-notif-btn" className="link" onClick={async () => setNotif(await requestNotificationPermission())}>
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
          <span id="perm-battery-ok" className="perm-ok" role="img" aria-label="סוללה ללא הגבלה">
            <CheckIcon size={20} />
          </span>
        ) : (
          <button id="perm-battery-btn" className="link" onClick={() => requestIgnoreBattery()}>
            פתיחה
          </button>
        )}
      </div>
      <div className="onb-foot">
        <button id="onb-finish" className="btn btn-grad btn-xl" onClick={() => actions.finishOnboarding({ startKg, weekday, lastInjection: last })}>
          יאללה, מתחילות
        </button>
      </div>
    </div>
  );
}
