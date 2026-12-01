package com.ibfix.mesiba;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.os.Build;

/** תזמון מדויק כשמותר, ואחרת תזמון רגיל. */
final class Alarms {

    private Alarms() {}

    static void setExact(AlarmManager am, long at, PendingIntent pi) {
        boolean exact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms();
        try {
            if (exact) {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
                return;
            }
        } catch (SecurityException ignored) {
            /* נופלים לתזמון לא מדויק */
        }
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
    }
}
