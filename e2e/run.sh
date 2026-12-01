#!/usr/bin/env bash
# בדיקות קצה-לקצה על אמולטור: מתקין את ה-APK החתום ועובר על האפליקציה כמו משתמשת.
# שימוש: e2e/run.sh <new.apk> <old-1.0.0.apk> <version> [1.0.2.apk] [1.1.0.apk]
# E2E_ONLY="7 9" מריץ רק את התרחישים האלה; E2E_ONLY=smoke מריץ רק בדיקת עשן (התקנה, פתיחה, מסך הבית).
# הקבוצות שרצות במקביל ב-CI מוגדרות ב-e2e/groups.json.
set -uo pipefail

APK="$(realpath "$1")"
OLD_APK="$(realpath "${2:-$1}")"
VERSION="${3:-}"
PREV_APK="$(realpath "${4:-$2}")"   # 1.0.2, לבדיקת ה-migration
V110_APK="$(realpath "${5:-$2}")"   # 1.1.0, לבדיקת השדרוג ל-1.2.0
BAND_TOKEN="e2e-token-not-a-real-one"
BAND_BASE="https://127.0.0.1:8443"
PKG=com.ibfix.mesiba
ROOT="$(cd "$(dirname "$0")" && pwd)"
MOCK="$ROOT/mock"
FLOWS="$ROOT/flows"
OUT="$ROOT/out"
export TZ=Asia/Jerusalem
export PATH="$PATH:$HOME/.maestro/bin"
export MAESTRO_CLI_NO_ANALYTICS=1
export MAESTRO_DRIVER_STARTUP_TIMEOUT=180000

rm -rf "$OUT" && mkdir -p "$OUT/debug"
cd "$OUT"

# כמו grep -q, אבל קורא את כל הקלט (כדי שלא ייכשל עם pipefail)
gq() { grep "$@" > /dev/null; }
log() { echo; echo "=== $* ==="; }
fail() { echo "ASSERTION FAILED: $*" >&2; return 1; }

# ---------- עזרי מכשיר ----------
shot() { timeout 30 adb exec-out screencap -p > "$OUT/$1.png" 2>/dev/null || true; [ -s "$OUT/$1.png" ] || rm -f "$OUT/$1.png"; }

flow() { # flow <file> [KEY=VALUE...]
  local name="$1"; shift
  local args=()
  for kv in "$@"; do args+=(-e "$kv"); done
  timeout 900 maestro test "${args[@]}" --debug-output "$OUT/debug/$name" "$FLOWS/$name.yaml" 2>&1 | tee "$OUT/debug/last-flow.txt"
  local rc=${PIPESTATUS[0]}
  # Maestro שנפל לפני שהריץ פקודה כלשהי (תקלת תשתית) מקבל ניסיון נוסף
  if [ $rc -ne 0 ] && ! grep -q "FAILED" "$OUT/debug/last-flow.txt"; then
    echo "maestro did not run the flow (rc=$rc), retrying once"
    sleep 5
    timeout 900 maestro test "${args[@]}" --debug-output "$OUT/debug/$name" "$FLOWS/$name.yaml"
    rc=$?
  fi
  collect_shots "$name"
  return $rc
}

# Maestro שומר את הצילומים בתיקייה נסתרת; מעתיקים אותם לתיקיית הפלט
collect_shots() {
  local f base
  while IFS= read -r f; do
    base="$(basename "$f")"
    case "$base" in
      screenshot-*) base="FAILED-$1-$(echo "$base" | tr -cd 'A-Za-z0-9._-')" ;;
    esac
    cp -f "$f" "$OUT/$base" 2> /dev/null || true
  done < <(find "$OUT/debug/$1" "$OUT" -maxdepth 6 -name '*.png' -path '*/.maestro/*' 2> /dev/null)
}

device_ok() { timeout 15 adb shell true > /dev/null 2>&1; }

# אם האמולטור נעלם — מדפיסים אבחון ומחכים שיחזור
ensure_device() {
  device_ok && return 0
  echo "!!! device is not reachable"
  timeout 10 adb devices || true
  pgrep -fa qemu | cut -c1-200 || echo "no qemu process"
  free -m || true
  sudo dmesg 2> /dev/null | tail -25 || true
  tail -60 "$OUT/logcat.txt" 2> /dev/null || true
  timeout 240 adb wait-for-device || { echo "!!! device did not come back"; return 1; }
  local t=0
  until [ "$(timeout 10 adb shell getprop sys.boot_completed 2> /dev/null | tr -d '\r')" = "1" ]; do
    sleep 3; t=$((t + 3)); [ "$t" -lt 240 ] || return 1
  done
  echo "!!! device came back (uptime: $(adb shell uptime | tr -d '\r'))"
  sleep 20
  prepare_device
}

set_clock() { # set_clock "YYYY-MM-DD HH:MM:SS" (שעון ישראל)
  local epoch
  epoch=$(date -d "$1" +%s)
  adb shell "date @$epoch" > /dev/null
  adb shell am broadcast -a android.intent.action.TIME_SET > /dev/null 2>&1 || true
  local now
  now=$(adb shell date +%s | tr -d '\r')
  if [ $((now - epoch)) -gt 20 ] || [ $((epoch - now)) -gt 20 ]; then
    fail "clock not set: wanted $1 ($epoch), device has $now"
    return 1
  fi
  echo "clock -> $1  (device: $(adb shell date | tr -d '\r'))"
}

prepare_device() {
  adb root > /dev/null 2>&1 || true
  adb wait-for-device
  sleep 2
  adb shell settings put global hide_error_dialogs 1
  adb shell settings put secure anr_show_background 0
  adb shell settings put global auto_time 0
  adb shell settings put global auto_time_zone 0
  adb shell cmd alarm set-timezone Asia/Jerusalem > /dev/null 2>&1 || adb shell setprop persist.sys.timezone Asia/Jerusalem
  adb shell cmd connectivity airplane-mode enable > /dev/null 2>&1 || true
  adb shell settings put secure show_ime_with_hard_keyboard 0 || true
  adb shell input keyevent KEYCODE_WAKEUP || true
  adb shell wm dismiss-keyguard || true
  echo "device time: $(adb shell date | tr -d '\r')"
}

# מצב נקי בלי חלונות הרשאה (לתרחישים שאינם בודקים את הפתיחה הראשונה)
fresh() {
  adb shell pm clear $PKG > /dev/null
  sleep 2   # ניקוי הנתונים סוגר גם את המשימה; לא מפעילים מחדש לפני שזה נגמר
  adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS
  adb shell dumpsys deviceidle whitelist +$PKG > /dev/null
  adb shell cmd statusbar collapse > /dev/null 2>&1 || true
}

close_dialogs() { adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS > /dev/null 2>&1 || true; }
launch() { close_dialogs; adb shell am start -n $PKG/.MainActivity > /dev/null; sleep 2; }
go_home() { adb shell input keyevent KEYCODE_HOME; sleep 1; }

onboard() { # onboard <weight> <weekday>
  launch
  flow onboard "WEIGHT=$1" "WEEKDAY=$2"
}

# ---------- עזרי התראות ----------
dump_notifs() { adb shell dumpsys notification --noredact 2> /dev/null | tr -d '\r'; }

all_notif_ids() { # כל מזהי ההתראות המוצגות כרגע של האפליקציה
  dump_notifs | grep -o "NotificationRecord([^:]*: pkg=$PKG [^ ]* id=[0-9]*" | sed 's/.*id=//' | grep -v '^2147483647$' | sort -n | uniq | tr '\n' ' ' | sed 's/ $//' || true
}

# רק זריקה, שקילה וגיבוי (מזהים עד 5999). ארוחות 6000+, סיכומים 7000+, מים 8000.
notif_ids() { all_notif_ids | tr ' ' '\n' | awk '$1 != "" && $1 < 6000' | tr '\n' ' ' | sed 's/ $//' || true; }

has_notif() { all_notif_ids | tr ' ' '\n' | gq -x "$1"; }
no_notif() { # no_notif <id> <label>
  has_notif "$1" && { fail "$2: notification $1 should not be shown. active: [$(all_notif_ids)]"; return 1; }
  echo "$2: notification $1 is not shown, as expected. active: [$(all_notif_ids)]"
}
app_in_front() { adb shell dumpsys activity activities 2> /dev/null | tr -d '\r' | grep -E "ResumedActivity|topResumedActivity" | gq "$PKG"; }

wait_notif() { # wait_notif <id> [seconds]
  local id="$1" limit="${2:-150}" t=0
  until has_notif "$id"; do
    sleep 3; t=$((t + 3))
    if [ "$t" -ge "$limit" ]; then
      echo "active notification ids: [$(all_notif_ids)]"
      echo "app alarms: $(app_alarm_count)"
      fail "notification $id did not appear within ${limit}s"
      return 1
    fi
  done
  echo "notification $id shown (after ${t}s). active: [$(all_notif_ids)]"
}

assert_notif_text() { dump_notifs | gq "$1" || { fail "no notification with text: $1"; return 1; }; echo "notification text ok: $1"; }

wait_notif_text() { # wait_notif_text <text> [seconds]
  local limit="${2:-150}" t=0
  until dump_notifs | gq "$1"; do
    sleep 5; t=$((t + 5))
    [ "$t" -lt "$limit" ] || { fail "no notification with text within ${limit}s: $1"; return 1; }
  done
  echo "notification text shown (after ${t}s): $1"
}

assert_ids() { # assert_ids "<expected ids>" <label>
  local got; got="$(notif_ids)"
  [ "$got" = "$1" ] || { fail "$2: expected notifications [$1] but got [$got]"; return 1; }
  echo "$2: notifications are [$got] as expected"
}

app_alarm_count() { adb shell dumpsys alarm 2> /dev/null | tr -d '\r' | grep -c "Alarm{.*$PKG" || true; }

shade_shot() { # צילום מגירת ההתראות
  adb shell cmd statusbar expand-notifications; sleep 2; shot "$1"; adb shell cmd statusbar collapse; sleep 1
}

# ---------- תרחישים ----------
s01_onboarding() {
  adb shell pm clear $PKG > /dev/null
  adb shell dumpsys deviceidle whitelist -$PKG > /dev/null
  set_clock "2026-12-06 06:30:00"
  launch
  flow 01-onboarding
  adb shell dumpsys package $PKG | gq "android.permission.POST_NOTIFICATIONS: granted=true" || fail "POST_NOTIFICATIONS not granted"
  adb shell dumpsys deviceidle whitelist | gq "$PKG" || fail "app is not exempt from battery optimisation"
  echo "permissions granted; battery optimisation disabled"
}

s02_weight() {
  fresh; set_clock "2026-12-06 06:30:00"
  onboard 82 "שני"
  flow 02-weight
}

s03_inject() {
  fresh; set_clock "2026-12-06 08:00:00"
  onboard 82 "ראשון"
  flow 03-inject
}

s04_weigh_notification() {
  fresh; set_clock "2026-12-06 06:30:00"
  onboard 82 "שני"
  go_home
  assert_ids "" "before weigh time"
  set_clock "2026-12-06 06:59:30"
  wait_notif 3000
  assert_notif_text "הגיע הזמן להישקל"
  shade_shot 04a-weigh-notification
}

s05_s06_injection_and_repeat() {
  fresh; set_clock "2026-12-06 08:30:00"
  onboard 82 "ראשון"
  go_home
  assert_ids "" "before injection time"
  set_clock "2026-12-06 08:59:30"
  wait_notif 100
  assert_notif_text "היום יום זריקה · צד שמאל"
  adb shell cmd statusbar expand-notifications; sleep 2
  flow 05-inject-action

  log "6. repeat reminder"
  go_home
  set_clock "2026-12-06 12:00:00"   # 3 שעות אחרי התזכורת, בלי לסמן
  wait_notif 1000
  assert_notif_text "עוד לא סימנת זריקה · צד שמאל"
  shade_shot 06a-repeat-reminder
  set_clock "2026-12-06 15:00:00"
  wait_notif 1001
  shade_shot 06b-second-repeat
  # מסמנים — כל התזכורות הפתוחות מתבטלות
  launch
  flow 06-mark-injected
  go_home
  sleep 3
  assert_ids "" "after marking the injection"
  set_clock "2026-12-06 18:00:00"
  sleep 25
  set_clock "2026-12-06 21:00:00"
  sleep 25
  assert_ids "" "repeat reminders after marking"
  shade_shot 06d-no-reminders-after-marking
}

s07_shabbat_and_holiday() {
  # שבת 12.12.2026: הדלקת נרות 16:16, צאת שבת 17:17. יום זריקה = שבת.
  fresh; set_clock "2026-12-10 10:00:00"
  onboard 82 "שבת"
  flow 07-enable-saturday
  go_home
  set_clock "2026-12-11 08:59:30"   # שישי: התזכורת הוקדמה מהשבת
  wait_notif 100
  assert_notif_text "היום יום זריקה"
  shade_shot 07d-friday-advanced-reminder
  set_clock "2026-12-11 16:00:00"   # לפני הדלקת נרות
  wait_notif 1001
  assert_ids "100 1000 1001 3001" "friday before candle lighting"
  set_clock "2026-12-11 19:00:00"   # ליל שבת
  sleep 25
  assert_ids "100 1000 1001 3001" "friday night"
  set_clock "2026-12-12 12:00:00"   # שבת בצהריים
  sleep 25
  assert_ids "100 1000 1001 3001" "shabbat noon (no new notification)"
  shade_shot 07e-shabbat-noon-nothing-new
  set_clock "2026-12-12 18:16:30"   # שעה אחרי צאת השבת
  wait_notif 1002
  assert_ids "100 1000 1001 1002 3001" "one hour after shabbat"
  shade_shot 07f-after-shabbat-resumed

  log "7b. injection day on a holiday"
  # פסח 22.04.2027 (חמישי). יום זריקה = חמישי, אז התזכורת מוקדמת לרביעי 21.04.
  fresh; set_clock "2027-04-18 10:00:00"
  onboard 82 "חמישי"
  flow shot "NAME=07g-home-holiday-week"
  go_home
  set_clock "2027-04-20 12:00:00"
  sleep 25
  has_notif 100 && { fail "injection reminder fired before the eve of the holiday"; return 1; }
  set_clock "2027-04-21 08:59:30"   # ערב חג
  wait_notif 100
  assert_notif_text "היום יום זריקה"
  shade_shot 07h-holiday-advanced-reminder
  set_clock "2027-04-22 09:00:30"   # החג עצמו
  sleep 25
  has_notif 1003 && { fail "a reminder fired during the holiday"; return 1; }
  assert_ids "100 1000 1001 1002 3001 3002 3003" "holiday morning (no new notification)"
}

s08_reboot() {
  adb install -r "$APK" > /dev/null || true
  # תאריך יחסי לזמן האמיתי, כי אחרי אתחול האמולטור חוזר לשעון האמיתי
  local sunday monday
  sunday=$(date -d "next sunday + 7 days" +%F)
  monday=$(date -d "$sunday + 1 day" +%F)
  fresh; set_clock "$sunday 06:30:00"
  onboard 82 "שני"
  go_home
  local before; before=$(app_alarm_count)
  echo "alarms before reboot: $before"
  [ "$before" -gt 0 ] || { fail "no alarms scheduled before reboot"; return 1; }
  adb reboot
  adb wait-for-device
  until [ "$(adb shell getprop sys.boot_completed 2> /dev/null | tr -d '\r')" = "1" ]; do sleep 3; done
  sleep 20
  prepare_device
  local after=0 t=0
  until [ "$after" -gt 0 ]; do
    after=$(app_alarm_count); sleep 5; t=$((t + 5))
    [ "$t" -lt 120 ] || { fail "alarms were not restored after reboot"; return 1; }
  done
  echo "alarms after reboot (app not opened): $after"
  set_clock "$monday 06:59:30"
  wait_notif 3001
  assert_notif_text "הגיע הזמן להישקל"
  shade_shot 08a-notification-after-reboot
}

s09_backup_restore() {
  fresh; set_clock "2026-12-06 10:00:00"
  adb shell rm -f /sdcard/Download/mesiba-backup-*.json
  onboard 82 "ראשון"
  flow 09a-backup
  adb shell ls -la /sdcard/Download/ | tr -d '\r'
  adb shell ls /sdcard/Download/ | gq "mesiba-backup-2026-12-06.json" || { fail "backup file not found in Downloads"; return 1; }
  adb shell cat /sdcard/Download/mesiba-backup-2026-12-06.json > "$OUT/mesiba-backup-2026-12-06.json"
  gq '"schema": 3' "$OUT/mesiba-backup-2026-12-06.json" || { fail "backup has no schema number"; return 1; }
  gq '"kg": 81.5' "$OUT/mesiba-backup-2026-12-06.json" || { fail "backup is missing the weight"; return 1; }
  # מוחקים את כל הנתונים
  fresh
  onboard 70 "שני"
  flow 09b-restore
}

s10_upgrade() {
  adb uninstall $PKG > /dev/null 2>&1 || true
  adb install "$OLD_APK" > /dev/null
  adb shell dumpsys package $PKG | sed -n '/versionName/p'
  adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS
  adb shell dumpsys deviceidle whitelist +$PKG > /dev/null
  set_clock "2026-12-06 10:00:00"
  launch
  flow 10a-old-version
  go_home
  adb install -r "$APK" > /dev/null || { fail "could not install the new version over 1.0.0"; return 1; }
  adb shell dumpsys package $PKG | sed -n '/versionName/p' | gq "$VERSION" || { fail "installed version is not $VERSION"; return 1; }
  launch
  flow 10b-after-upgrade "VERSION=$VERSION"
}

s11_water() {
  # תזכורת לפי קצב וכפתור בהתראה. 10:00: צפוי 333 מ"ל, נשתה 0 → מאחורי הקצב → תזכורת
  fresh; set_clock "2026-12-06 09:00:00"
  onboard 82 "חמישי"
  go_home
  sleep 15
  no_notif 8000 "09:00, no slot with a deficit yet"
  set_clock "2026-12-06 09:59:30"
  wait_notif 8000
  assert_notif_text "הגיע הזמן לשתות"
  adb shell cmd statusbar expand-notifications; sleep 2
  flow 11b-water-notif
  adb shell cmd statusbar collapse; sleep 1
  no_notif 8000 "after tapping the cup button"
  app_in_front && { fail "the notification button opened the app"; return 1; }
  echo "cup logged from the notification without opening the app"
  launch
  flow 11c-water-after          # 0.2 נספר; מוסיפים שני בקבוקים → 1.6 ליטר
  go_home
  # 12:00: צפוי 667 מ"ל, נשתה 1600 → בקצב → אין תזכורת
  set_clock "2026-12-06 11:59:30"
  sleep 75
  no_notif 8000 "12:00, ahead of pace"
  shade_shot 11i-no-reminder-when-on-pace

  log "11b. water from the app"
  fresh; set_clock "2026-12-06 09:00:00"
  onboard 82 "חמישי"
  flow 11a-water-app            # בית, מסך מים, כמות חופשית, מחיקה
}

s12_food() {
  fresh; set_clock "2026-12-06 12:00:00"
  onboard 82 "שני"
  flow 12-food                  # צהריים נרשמה
  go_home
  set_clock "2026-12-06 13:29:30"
  sleep 75
  no_notif 6001 "lunch reminder (lunch already logged)"
  set_clock "2026-12-06 19:29:30"
  wait_notif 6002
  assert_notif_text "ארוחת ערב"
  no_notif 6001 "lunch reminder"
  shade_shot 12f-dinner-reminder
}

s13_feel_badge() {
  fresh; set_clock "2026-12-06 10:00:00"
  onboard 82 "ראשון"
  flow 13-feel
}

s14_summaries() {
  # מוצאי שבת 12.12.2026 (השבת יצאה ב-17:17)
  fresh; set_clock "2026-12-12 20:00:00"
  onboard 82 "שני"
  flow 14-summaries
  sleep 2
  app_in_front && { fail "the share sheet did not open"; return 1; }
  adb shell dumpsys activity activities | tr -d '\r' | grep -E "ResumedActivity|topResumedActivity" | head -2
  adb shell input keyevent KEYCODE_BACK; sleep 2
  go_home
  set_clock "2026-12-12 20:59:30"
  wait_notif 7000
  assert_notif_text "הסיכום היומי מוכן"
  shade_shot 14e-daily-summary-notification
  set_clock "2026-12-13 08:59:30"      # יום ראשון בבוקר
  wait_notif_text "הסיכום השבועי מוכן"
  shade_shot 14f-weekly-summary-notification

  log "14b. monthly summary on the 1st"
  fresh; set_clock "2026-12-31 20:00:00"
  onboard 82 "שני"
  go_home
  set_clock "2027-01-01 08:59:30"      # ה-1 לחודש
  wait_notif_text "הסיכום החודשי מוכן"
  shade_shot 14g-monthly-summary-notification
}

s15_migration() {
  adb uninstall $PKG > /dev/null 2>&1 || true
  adb install "$PREV_APK" > /dev/null
  adb shell dumpsys package $PKG | sed -n '/versionName/p'
  adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS
  adb shell dumpsys deviceidle whitelist +$PKG > /dev/null
  set_clock "2026-12-06 10:00:00"
  onboard 82 "ראשון"
  flow 15a-v102
  go_home
  adb install -r "$APK" > /dev/null || { fail "could not install the new version over the previous one"; return 1; }
  adb shell dumpsys package $PKG | sed -n '/versionName/p' | gq "$VERSION" || { fail "installed version is not $VERSION"; return 1; }
  launch
  flow 15b-migrated "VERSION=$VERSION"
}

s16_widget() {
  fresh; set_clock "2026-12-06 10:00:00"
  onboard 82 "שני"
  flow 16a-widget-add "BTN=set-widget-medium"
  sleep 3
  go_home; sleep 2
  flow 16b-widget-use
  app_in_front && { fail "the widget button opened the app"; return 1; }
  launch
  flow 16c-widget-app
  # הווידג'ט הקטן
  flow 16a-widget-add "BTN=set-widget-small"
  sleep 3
  go_home; sleep 2
  shot 16f-both-widgets
  adb shell dumpsys appwidget | tr -d '\r' | grep -c "provider=.*$PKG" | xargs echo "widgets bound:"
  [ "$(adb shell dumpsys appwidget | tr -d '\r' | grep -c "InjectionWidget\|InjectionWaterWidget")" -ge 2 ] || { fail "widgets are not registered"; return 1; }
}

# ---------- בדיקת עשן (אחרי מיזוג ל-main) ----------
s00_smoke() {
  fresh
  onboard 82 "ראשון"
  shot smoke-home
  [ -z "$VERSION" ] || adb shell dumpsys package $PKG | sed -n '/versionName/p' | gq "$VERSION" || { fail "installed version is not $VERSION"; return 1; }
}

# ---------- צמיד (מול שרת הדמה המקומי) ----------
mock_mode() { echo "$1" > "$MOCK/state/mode"; }
mock_log() { cat "$MOCK/state/requests.log"; }
# האמולטור נשאר במצב טיסה (אחרת האפליקציות של המערכת מתעוררות ומאטות הכול);
# שרת הדמה נגיש דרך adb reverse על 127.0.0.1, ו"בלי רשת" = ביטול ההפניה.
mock_on() { adb reverse tcp:8443 tcp:8443 > /dev/null; echo "mock server reachable on the device at 127.0.0.1:8443"; }
mock_off() { adb reverse --remove tcp:8443 > /dev/null 2>&1 || true; }
pair_intent() { # pair_intent <token> <base>
  adb shell am start -n $PKG/.PairActivity -a com.ibfix.mesiba.PAIR --es token "$1" --es base "$2" > /dev/null
  sleep 2
}

s17_band() {
  [ -f "$MOCK/state/cert.pem" ] || { fail "the mock server certificate is missing (run e2e/mock/make-cert.sh and server.py)"; return 1; }
  bash "$MOCK/trust-ca.sh"
  mock_mode v1; : > "$MOCK/state/requests.log"
  fresh; set_clock "2026-12-06 10:00:00"
  mock_on
  onboard 82 "ראשון"
  flow 17a-body-empty

  log "17b. pairing through the intent"
  pair_intent "$BAND_TOKEN" "http://127.0.0.1:8443"       # לא https: נדחה
  flow 17b-pair-invalid
  pair_intent "$BAND_TOKEN" "$BAND_BASE"
  flow 17c-pair                                           # אישור, סנכרון ראשון, "הגוף שלי"
  mock_log
  mock_log | head -1 | gq '/api/mesiba/v1/days {} auth=ok' || { fail "the first sync should fetch the whole history with a valid token"; return 1; }

  log "17c. second sync uses since + the last three days"
  mock_mode v2; : > "$MOCK/state/requests.log"
  flow 17d-resync
  mock_log
  mock_log | gq '"since": "2026-12-06T08:00:00Z"' || { fail "the second sync did not send since"; return 1; }
  mock_log | gq '"from": "2026-12-03", "to": "2026-12-06"' || { fail "the second sync did not refetch the last three days"; return 1; }

  log "17d. summaries, patterns, export"
  flow 17e-integrations
  sleep 2
  app_in_front && { fail "the export share sheet did not open"; return 1; }
  adb shell input keyevent KEYCODE_BACK; sleep 2

  log "17e. the server revokes the token (401)"
  mock_mode 401
  launch
  : > "$MOCK/state/requests.log"
  flow 17f-revoked || { echo "requests the mock server saw:"; mock_log; return 1; }
  mock_log | gq "auth=" || { fail "no sync request reached the mock server"; return 1; }

  log "17f. offline"
  mock_mode v2
  pair_intent "$BAND_TOKEN" "$BAND_BASE"
  flow 17g-repair
  mock_off
  flow 17h-offline
}

s18_upgrade_110() {
  adb uninstall $PKG > /dev/null 2>&1 || true
  adb install "$V110_APK" > /dev/null
  adb shell dumpsys package $PKG | sed -n '/versionName/p'
  adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS
  adb shell dumpsys deviceidle whitelist +$PKG > /dev/null
  set_clock "2026-12-06 10:00:00"
  onboard 82 "ראשון"
  flow 18a-v110
  go_home
  adb install -r "$APK" > /dev/null || { fail "could not install the new version over 1.1.0"; return 1; }
  adb shell dumpsys package $PKG | sed -n '/versionName/p' | gq "$VERSION" || { fail "installed version is not $VERSION"; return 1; }
  launch
  flow 18b-upgraded "VERSION=$VERSION"
}

# ---------- הרצה ----------
RESULTS=()
FAILED=0
run() { # run <label> <function>
  log "$1"
  ( set -e; "$2" )
  local rc=$?
  if [ $rc -eq 0 ]; then
    RESULTS+=("PASS  $1")
  else
    RESULTS+=("FAIL  $1")
    FAILED=1
    shot "FAILED-$2"
    echo "--- active notifications: [$(notif_ids)]"
    echo "--- view hierarchy at failure:"
    timeout 90 maestro hierarchy 2> /dev/null | grep -o '"\(text\|resource-id\|accessibilityText\|hintText\)" *: *"[^"]\+"' | head -80 || true
    timeout 30 adb logcat -d -t 300 2> /dev/null | grep -E "Capacitor|chromium|AndroidRuntime" | tail -30 || true
    ensure_device || { echo "emulator is gone, stopping"; printf '%s\n' "${RESULTS[@]}" | tee "$OUT/summary.txt"; exit 1; }
  fi
}

prepare_device
# נותנים למערכת להתייצב אחרי העלייה, לפני שמתחילים להזיז שעון
sleep 45
close_dialogs
adb install -r "$APK" > /dev/null || { echo "could not install $APK"; exit 1; }
adb shell dumpsys package $PKG | sed -n '/versionName/p'

# לוג המכשיר נשמר לקובץ לאורך כל הריצה
( while true; do timeout 20 adb wait-for-device && adb logcat -v time >> "$OUT/logcat.txt" 2> /dev/null; sleep 3; done ) &
LOGCAT_PID=$!
trap 'kill $LOGCAT_PID 2> /dev/null; pkill -f "adb logcat" 2> /dev/null' EXIT

ONLY="${E2E_ONLY:-}"
want() {
  if [ "$1" = smoke ]; then [ "$ONLY" = smoke ]; return; fi
  [ -z "$ONLY" ] || echo " $ONLY " | gq " $1 "
}

want smoke && run "smoke: install, open, home screen" s00_smoke
want 1 && run "1. onboarding and permissions" s01_onboarding
want 2 && run "2. weight: add, edit, delete" s02_weight
want 3 && run "3. injection sheet, side rotation, pen doses" s03_inject
want 4 && run "4. weigh notification" s04_weigh_notification
want 5 && run "5+6. injection notification, action button, repeat reminders" s05_s06_injection_and_repeat
want 7 && run "7. shabbat and holiday" s07_shabbat_and_holiday
want 9 && run "9. backup and restore" s09_backup_restore
want 10 && run "10. upgrade from 1.0.0 keeps data" s10_upgrade
want 11 && run "11. water: app, notification button, pace-based reminder" s11_water
want 12 && run "12. food search and meal reminder" s12_food
want 13 && run "13. feeling, badge, patterns" s13_feel_badge
want 14 && run "14. daily, weekly and monthly summaries" s14_summaries
want 15 && run "15. migration from 1.0.2 with data" s15_migration
want 16 && run "16. home screen widget" s16_widget
want 18 && run "18. upgrade from 1.1.0 with data" s18_upgrade_110
want 17 && run "17. band: pairing, sync, body screen, 401, offline" s17_band
mock_off
want 8 && run "8. alarms survive reboot" s08_reboot

[ ${#RESULTS[@]} -gt 0 ] || { echo "no scenario matched E2E_ONLY=\"$ONLY\""; exit 1; }
log "SUMMARY"
printf '%s\n' "${RESULTS[@]}" | tee "$OUT/summary.txt"
ls "$OUT"/*.png 2> /dev/null | wc -l | xargs echo "screenshots:"
exit $FAILED
