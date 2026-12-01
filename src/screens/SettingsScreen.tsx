import { useEffect, useRef, useState } from 'react';
import { Dialog, Header, NumberValue, PickerValue, Row, SelectValue, Toggle } from '../components/ui';
import { parseBackup } from '../lib/backup';
import { fmtDate, timeOf } from '../lib/dates';
import { isIgnoringBattery, isNative, pinWidget, requestIgnoreBattery } from '../lib/native';
import { hasNotificationPermission, requestNotificationPermission } from '../lib/notifications';
import { DOSES, SITE_LABEL, WEEKDAYS, WEEKDAYS_SHORT, type Side, type Site } from '../lib/types';
import { APP_VERSION } from '../lib/update';
import { useStore } from '../store';
import { HOW_TO_CONNECT } from './BodyScreen';

export function SettingsScreen({
  onBack,
  onCheckUpdate,
  toast,
}: {
  onBack: () => void;
  onCheckUpdate: () => Promise<'none' | 'found' | 'error'>;
  toast: (t: string) => void;
}) {
  const { data, actions, band } = useStore();
  const s = data.settings;
  const [syncing, setSyncing] = useState(false);
  const [askDisconnect, setAskDisconnect] = useState(false);
  const set = actions.updateSettings;
  const fileRef = useRef<HTMLInputElement>(null);
  const [restoreText, setRestoreText] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [notifOk, setNotifOk] = useState(true);
  const [batteryOk, setBatteryOk] = useState(true);

  const refreshPerms = async () => {
    if (!isNative) return;
    setNotifOk(await hasNotificationPermission());
    setBatteryOk(await isIgnoringBattery());
  };
  useEffect(() => {
    void refreshPerms();
    const h = () => document.visibilityState === 'visible' && void refreshPerms();
    document.addEventListener('visibilitychange', h);
    const id = window.setInterval(h, 2000);
    return () => {
      document.removeEventListener('visibilitychange', h);
      window.clearInterval(id);
    };
  }, []);

  const toggleDay = (d: number) => {
    const has = s.weighDays.includes(d);
    void set({ weighDays: has ? s.weighDays.filter((x) => x !== d) : [...s.weighDays, d].sort() });
  };

  const pickFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      const text = await f.text();
      parseBackup(text);
      setRestoreText(text);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'קובץ הגיבוי פגום');
    }
    if (fileRef.current) fileRef.current.value = '';
  };

  return (
    <div className="screen">
      <Header title="הגדרות" onBack={onBack} />
      <main className="page settings">
        <section className="card set">
          <h2>זריקה</h2>
          <Row label="יום בשבוע">
            <SelectValue id="set-inj-weekday" label="יום בשבוע" value={s.injWeekday} options={WEEKDAYS.map((l, v) => ({ v, l }))} onChange={(v) => set({ injWeekday: v })} />
          </Row>
          <Row label="שעת תזכורת">
            <PickerValue type="time" label="שעת תזכורת" value={s.injTime} display={s.injTime} onChange={(v) => set({ injTime: v })} />
          </Row>
          <Row label="מינון" hint="שינוי חל מהזריקה הבאה">
            <SelectValue label="מינון" value={s.doseMg} options={DOSES.map((d) => ({ v: d, l: `${d} מ"ג` }))} onChange={(v) => set({ doseMg: v })} />
          </Row>
          <Row label="אזור">
            <SelectValue
              label="אזור"
              value={s.site}
              options={(Object.keys(SITE_LABEL) as Site[]).map((v) => ({ v, l: SITE_LABEL[v] }))}
              onChange={(v) => set({ site: v })}
            />
          </Row>
          <div className="sep" />
          <Row label="רוטציית צדדים">
            <Toggle label="רוטציית צדדים" on={s.rotation} onChange={(v) => set({ rotation: v })} />
          </Row>
          <Row label="צד התחלה">
            <SelectValue<Side>
              label="צד התחלה"
              value={s.startSide}
              options={[
                { v: 'left', l: 'שמאל' },
                { v: 'right', l: 'ימין' },
              ]}
              onChange={(v) => set({ startSide: v })}
            />
          </Row>
          <div className="sep" />
          <Row label="תזכורת חוזרת" hint="עד שמסמנים שהזרקת">
            <Toggle label="תזכורת חוזרת" on={s.repeatOn} onChange={(v) => set({ repeatOn: v })} />
          </Row>
          {s.repeatOn && (
            <Row label="כל כמה זמן">
              <SelectValue
                label="כל כמה זמן"
                value={s.repeatHours}
                options={[1, 2, 3, 4].map((v) => ({ v, l: v === 1 ? 'כל שעה' : v === 2 ? 'כל שעתיים' : `כל ${v} שעות` }))}
                onChange={(v) => set({ repeatHours: v })}
              />
            </Row>
          )}
        </section>

        <section className="card set">
          <h2>שקילה</h2>
          <Row label="תזכורת יומית">
            <Toggle label="תזכורת שקילה יומית" on={s.weighOn} onChange={(v) => set({ weighOn: v })} />
          </Row>
          {s.weighOn && (
            <>
              <Row label="שעה">
                <PickerValue type="time" label="שעת שקילה" value={s.weighTime} display={s.weighTime} onChange={(v) => set({ weighTime: v })} />
              </Row>
              <div className="days" role="group" aria-label="ימי שקילה">
                {WEEKDAYS_SHORT.map((l, d) => (
                  <button key={d} id={`weigh-day-${d}`} className={s.weighDays.includes(d) ? 'on' : ''} aria-pressed={s.weighDays.includes(d)} onClick={() => toggleDay(d)}>
                    {l}
                  </button>
                ))}
              </div>
            </>
          )}
          <div className="sep" />
          <Row label="משקל התחלה">
            <NumberValue label="משקל התחלה" value={s.startKg} decimals={1} min={20} max={400} nullable onChange={(v) => set({ startKg: v })} />
            <em>ק"ג</em>
          </Row>
          <Row label="יעד" hint="לא חובה">
            <NumberValue label="יעד" value={s.goalKg} decimals={1} min={20} max={400} nullable onChange={(v) => set({ goalKg: v })} />
            <em>ק"ג</em>
          </Row>
        </section>

        <section className="card set" id="set-water">
          <h2>שתייה</h2>
          <Row label="יעד יומי">
            <NumberValue id="set-water-goal" label="יעד מים יומי" value={s.waterGoalMl} min={500} max={6000} onChange={(v) => v != null && set({ waterGoalMl: v })} />
            <em>מ"ל</em>
          </Row>
          <Row label="בקבוק">
            <NumberValue id="set-bottle" label="גודל בקבוק" value={s.bottleMl} min={50} max={3000} onChange={(v) => v != null && set({ bottleMl: v })} />
            <em>מ"ל</em>
          </Row>
          <Row label="כוס">
            <NumberValue id="set-cup" label="גודל כוס" value={s.cupMl} min={50} max={1000} onChange={(v) => v != null && set({ cupMl: v })} />
            <em>מ"ל</em>
          </Row>
          <div className="sep" />
          <Row label="תזכורות שתייה" hint="רק כשאת מאחורי הקצב של היעד">
            <Toggle id="set-water-rem" label="תזכורות שתייה" on={s.waterRemOn} onChange={(v) => set({ waterRemOn: v })} />
          </Row>
          {s.waterRemOn && (
            <>
              <Row label="כל כמה זמן">
                <SelectValue
                  label="מרווח תזכורות שתייה"
                  value={s.waterRemEveryMin}
                  options={[60, 90, 120, 180, 240].map((v) => ({ v, l: v === 60 ? 'כל שעה' : v === 90 ? 'כל שעה וחצי' : v === 120 ? 'כל שעתיים' : `כל ${v / 60} שעות` }))}
                  onChange={(v) => set({ waterRemEveryMin: v })}
                />
              </Row>
              <Row label="משעה">
                <PickerValue type="time" label="תזכורות שתייה משעה" value={s.waterRemFrom} display={s.waterRemFrom} onChange={(v) => set({ waterRemFrom: v })} />
              </Row>
              <Row label="עד שעה">
                <PickerValue type="time" label="תזכורות שתייה עד שעה" value={s.waterRemTo} display={s.waterRemTo} onChange={(v) => set({ waterRemTo: v })} />
              </Row>
            </>
          )}
        </section>

        <section className="card set" id="set-food">
          <h2>אוכל</h2>
          <Row label="תזכורות ארוחה" hint="רק לארוחה שעוד לא נרשמה">
            <Toggle id="set-meal-rem" label="תזכורות ארוחה" on={s.mealRemOn} onChange={(v) => set({ mealRemOn: v })} />
          </Row>
          {s.mealRemOn && (
            <>
              <Row label="בוקר">
                <PickerValue type="time" label="תזכורת ארוחת בוקר" value={s.mealBreakfast} display={s.mealBreakfast} onChange={(v) => set({ mealBreakfast: v })} />
              </Row>
              <Row label="צהריים">
                <PickerValue type="time" label="תזכורת ארוחת צהריים" value={s.mealLunch} display={s.mealLunch} onChange={(v) => set({ mealLunch: v })} />
              </Row>
              <Row label="ערב">
                <PickerValue type="time" label="תזכורת ארוחת ערב" value={s.mealDinner} display={s.mealDinner} onChange={(v) => set({ mealDinner: v })} />
              </Row>
            </>
          )}
        </section>

        <section className="card set" id="set-summaries">
          <h2>סיכומים</h2>
          <Row label="סיכום יומי">
            <Toggle id="set-sum-daily" label="סיכום יומי" on={s.sumDailyOn} onChange={(v) => set({ sumDailyOn: v })} />
          </Row>
          {s.sumDailyOn && (
            <Row label="שעה">
              <PickerValue type="time" label="שעת הסיכום היומי" value={s.sumDailyTime} display={s.sumDailyTime} onChange={(v) => set({ sumDailyTime: v })} />
            </Row>
          )}
          <Row label="סיכום שבועי" hint="ביום ראשון ב-09:00">
            <Toggle id="set-sum-weekly" label="סיכום שבועי" on={s.sumWeeklyOn} onChange={(v) => set({ sumWeeklyOn: v })} />
          </Row>
          <Row label="סיכום חודשי" hint="ב-1 לחודש ב-09:00">
            <Toggle id="set-sum-monthly" label="סיכום חודשי" on={s.sumMonthlyOn} onChange={(v) => set({ sumMonthlyOn: v })} />
          </Row>
          <p className="set-note">אין התראות בין 22:00 ל-07:00, וגם לא בשבת ובחג.</p>
        </section>

        <section className="card set" id="set-band">
          <h2>צמיד</h2>
          <Row label="מצב">
            <span id="band-state" className={band.state === 'connected' ? 'ok' : 'ver'}>
              {band.state === 'connected' ? 'מחובר' : band.state === 'revoked' ? 'מנותק' : 'לא מחובר'}
            </span>
          </Row>
          <Row label="סנכרון אחרון">
            <span id="band-last" className="ver">
              {band.lastSyncAt ? `${fmtDate(band.lastSyncAt)} ${timeOf(new Date(band.lastSyncAt))}` : '—'}
            </span>
          </Row>
          {band.state === 'connected' ? (
            <div className="set-btns">
              <button
                id="band-sync"
                className="btn btn-grad"
                disabled={syncing}
                onClick={async () => {
                  setSyncing(true);
                  const r = await actions.syncBand();
                  setSyncing(false);
                  // כישלון רשת שקט: בלי הודעת שגיאה, ננסה שוב בפעם הבאה
                  if (r === 'ok') toast('הצמיד סונכרן');
                }}
              >
                {syncing ? 'מסנכרן…' : 'סנכרן עכשיו'}
              </button>
              <button id="band-disconnect" className="btn btn-ghost" onClick={() => setAskDisconnect(true)}>
                נתק
              </button>
            </div>
          ) : (
            <p className="set-note" id="band-how">
              {band.state === 'revoked' && 'החיבור בוטל בצד השרת. הנתונים שכבר סונכרנו נשארו. '}
              {HOW_TO_CONNECT}
            </p>
          )}
        </section>

        {isNative && (
          <section className="card set" id="set-widget">
            <h2>ווידג'ט</h2>
            <div className="set-btns">
              <button
                id="set-widget-medium"
                className="btn btn-ghost"
                onClick={async () => {
                  if (!(await pinWidget('medium'))) toast('המסך הראשי שלך לא תומך בהוספה מכאן. לחיצה ארוכה על המסך הראשי ← ווידג\'טים');
                }}
              >
                זריקה ומים
              </button>
              <button
                id="set-widget-small"
                className="btn btn-ghost"
                onClick={async () => {
                  if (!(await pinWidget('small'))) toast('המסך הראשי שלך לא תומך בהוספה מכאן. לחיצה ארוכה על המסך הראשי ← ווידג\'טים');
                }}
              >
                זריקה
              </button>
            </div>
            <p className="set-note">מוסיף ווידג'ט למסך הבית של הטלפון.</p>
          </section>
        )}

        <section className="card set">
          <h2>עטים</h2>
          <Row label="מנות בעט מלא">
            <NumberValue
              label="מנות בעט מלא"
              value={s.dosesPerPen}
              min={1}
              max={12}
              onChange={(v) => v != null && set({ dosesPerPen: v, dosesLeft: Math.min(s.dosesLeft, v) })}
            />
          </Row>
          <Row label="מנות שנותרו בעט הנוכחי">
            <NumberValue label="מנות שנותרו" value={s.dosesLeft} min={0} max={s.dosesPerPen} onChange={(v) => v != null && set({ dosesLeft: v })} />
          </Row>
          <Row label="עטים בבית">
            <NumberValue label="עטים בבית" value={s.pensAtHome} min={0} max={99} onChange={(v) => v != null && set({ pensAtHome: v })} />
          </Row>
          <Row label="התראת מרשם" hint="כשנשארת זריקה אחרונה">
            <Toggle label="התראת מרשם" on={s.rxAlert} onChange={(v) => set({ rxAlert: v })} />
          </Row>
        </section>

        <section className="card set">
          <h2>גיבוי</h2>
          <div className="set-btns">
            <button
              id="set-backup"
              className="btn btn-grad"
              onClick={async () => {
                try {
                  if (await actions.backupNow()) toast('הגיבוי נשמר');
                } catch {
                  toast('הגיבוי לא נשמר');
                }
              }}
            >
              גבה עכשיו
            </button>
            <button id="set-restore" className="btn btn-ghost" onClick={() => fileRef.current?.click()}>
              שחזר מקובץ
            </button>
            <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => pickFile(e.target.files?.[0])} />
          </div>
          <p className="set-note">
            {data.meta.lastBackupAt ? `גיבוי אחרון: ${fmtDate(data.meta.lastBackupAt)}` : 'עוד לא נעשה גיבוי'}
          </p>
          <div className="sep" />
          <Row label="תזכורת גיבוי">
            <Toggle label="תזכורת גיבוי" on={s.backupOn} onChange={(v) => set({ backupOn: v })} />
          </Row>
          {s.backupOn && (
            <Row label="כל כמה ימים">
              <NumberValue label="כל כמה ימים" value={s.backupDays} min={1} max={365} onChange={(v) => v != null && set({ backupDays: v })} />
              <em>יום</em>
            </Row>
          )}
        </section>

        {isNative && (
          <section className="card set">
            <h2>הרשאות</h2>
            <Row label="התראות">
              {notifOk ? (
                <span className="ok">פעיל</span>
              ) : (
                <button
                  className="link"
                  onClick={async () => {
                    await requestNotificationPermission();
                    await refreshPerms();
                    actions.resync();
                  }}
                >
                  הפעלה
                </button>
              )}
            </Row>
            <Row label="ללא הגבלת סוללה" hint="כדי שתזכורות יגיעו בזמן">
              {batteryOk ? (
                <span className="ok">פעיל</span>
              ) : (
                <button className="link" onClick={() => requestIgnoreBattery()}>
                  הפעלה
                </button>
              )}
            </Row>
          </section>
        )}

        <section className="card set">
          <Row label="גרסה נוכחית">
            <span className="ver">{APP_VERSION}</span>
          </Row>
          <div className="set-btns">
            <button
              className="btn btn-ghost"
              disabled={checking}
              onClick={async () => {
                setChecking(true);
                const r = await onCheckUpdate();
                setChecking(false);
                if (r === 'none') toast('הגרסה שלך מעודכנת');
                if (r === 'error') toast('לא הצלחתי לבדוק — אין חיבור לרשת?');
              }}
            >
              {checking ? 'בודק…' : 'בדוק עדכון'}
            </button>
          </div>
        </section>
      </main>
      {askDisconnect && (
        <Dialog
          title="לנתק את הצמיד?"
          text="הנתונים שכבר סונכרנו יישארו באפליקציה. כדי להתחבר שוב צריך לחבר מחדש מאפליקציית הצמיד."
          confirm="ניתוק"
          danger
          onCancel={() => setAskDisconnect(false)}
          onConfirm={async () => {
            setAskDisconnect(false);
            await actions.disconnectBand();
          }}
        />
      )}
      {restoreText && (
        <Dialog
          title="לשחזר מהגיבוי?"
          text="כל הנתונים וההגדרות שבטלפון יוחלפו בנתונים שבקובץ."
          confirm="שחזור"
          danger
          onCancel={() => setRestoreText(null)}
          onConfirm={async () => {
            const t = restoreText;
            setRestoreText(null);
            try {
              await actions.restore(t);
              toast('הנתונים שוחזרו');
            } catch (e) {
              toast(e instanceof Error ? e.message : 'השחזור נכשל');
            }
          }}
        />
      )}
    </div>
  );
}
