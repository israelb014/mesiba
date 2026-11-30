import { useEffect, useRef, useState } from 'react';
import { Dialog, Header, NumberValue, PickerValue, Row, SelectValue, Toggle } from '../components/ui';
import { parseBackup } from '../lib/backup';
import { fmtDate } from '../lib/dates';
import { isIgnoringBattery, isNative, requestIgnoreBattery } from '../lib/native';
import { hasNotificationPermission, requestNotificationPermission } from '../lib/notifications';
import { DOSES, SITE_LABEL, WEEKDAYS, WEEKDAYS_SHORT, type Side, type Site } from '../lib/types';
import { APP_VERSION } from '../lib/update';
import { useStore } from '../store';

export function SettingsScreen({
  onBack,
  onCheckUpdate,
  toast,
}: {
  onBack: () => void;
  onCheckUpdate: () => Promise<'none' | 'found' | 'error'>;
  toast: (t: string) => void;
}) {
  const { data, actions } = useStore();
  const s = data.settings;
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
