package com.ibfix.mesiba;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import org.json.JSONArray;
import org.json.JSONObject;

/** תזכורות שתייה: התראה אחת בשרשרת. כל הפעלה בודקת את התנאים ומתזמנת את המשבצת הבאה. */
public class WaterReminder extends BroadcastReceiver {

    static final int NOTIFICATION_ID = 8000;
    static final String CHANNEL = "water";
    private static final String ACTION = "com.ibfix.mesiba.WATER_SLOT";
    private static final String EXTRA_SLOT = "slot";
    private static final String KEY_LAST_EVAL = "waterLastEval";
    private static final long MIN = 60000L;
    private static final long LATE_LIMIT = 90 * MIN;
    private static final long RECENT_DRINK = 30 * MIN;
    private static final int QUIET_END = 7 * 60; // 07:00
    private static final int QUIET_START = 22 * 60; // 22:00

    /** הגדרות התזכורת מתוך תמונת המצב; null אם כבוי או לא תקין. */
    private static final class Slots {
        int from, to, every;
    }

    private static int minutes(String hhmm, int def) {
        try {
            String[] p = hhmm.split(":");
            return Integer.parseInt(p[0]) * 60 + Integer.parseInt(p[1]);
        } catch (Exception e) {
            return def;
        }
    }

    private static Slots slots(JSONObject st) {
        if (st == null) return null;
        JSONObject rem = st.optJSONObject("rem");
        if (rem == null || !rem.optBoolean("on", false)) return null;
        Slots s = new Slots();
        s.from = minutes(rem.optString("from", "08:00"), 8 * 60);
        s.to = minutes(rem.optString("to", "20:00"), 20 * 60);
        s.every = Math.max(15, rem.optInt("everyMin", 120));
        if (s.to <= s.from) return null;
        return s;
    }

    private static long slotTime(long dayStart, int minuteOfDay) {
        java.util.Calendar c = java.util.Calendar.getInstance();
        c.setTimeInMillis(dayStart);
        c.set(java.util.Calendar.HOUR_OF_DAY, minuteOfDay / 60);
        c.set(java.util.Calendar.MINUTE, minuteOfDay % 60);
        return c.getTimeInMillis();
    }

    /** המשבצת הראשונה שאחרי הרגע הנתון. */
    private static long nextSlot(Slots s, long after) {
        long day = NativeState.dayStart(after);
        for (int d = 0; d < 3; d++) {
            for (int m = s.from; m <= s.to; m += s.every) {
                long t = slotTime(day, m);
                if (t > after) return t;
            }
            day = NativeState.dayStart(day + 26 * 3600000L);
        }
        return -1;
    }

    /** המשבצת האחרונה של היום שכבר הגיעה (<= now), או -1. */
    private static long latestSlot(Slots s, long now) {
        long day = NativeState.dayStart(now);
        long best = -1;
        for (int m = s.from; m <= s.to; m += s.every) {
            long t = slotTime(day, m);
            if (t <= now) best = t;
        }
        return best;
    }

    private static PendingIntent alarmIntent(Context ctx, long slot) {
        Intent i = new Intent(ctx, WaterReminder.class).setAction(ACTION).putExtra(EXTRA_SLOT, slot);
        return PendingIntent.getBroadcast(ctx, 8001, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** מתזמן את המשבצת הבאה (או מבטל, אם התזכורות כבויות). */
    static void schedule(Context context) {
        Context ctx = context.getApplicationContext();
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        Slots s = slots(NativeState.state(ctx));
        if (s == null) {
            am.cancel(alarmIntent(ctx, 0));
            return;
        }
        long next = nextSlot(s, System.currentTimeMillis());
        if (next < 0) return;
        Alarms.setExact(am, next, alarmIntent(ctx, next));
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        Context ctx = context.getApplicationContext();
        try {
            evaluate(ctx, intent.getLongExtra(EXTRA_SLOT, 0));
        } catch (Exception ignored) {
            /* לא מפילים את השרשרת בגלל תקלה בבדיקה */
        }
        schedule(ctx);
    }

    private static void evaluate(Context ctx, long intended) {
        JSONObject st = NativeState.state(ctx);
        Slots s = slots(st);
        if (s == null) return;
        long now = System.currentTimeMillis();
        // אם ההתראה התעכבה (או שהשעון קפץ) — בודקים את המשבצת האחרונה שהגיעה, אם היא טרייה
        long slot = latestSlot(s, now);
        if (slot < 0 || slot < intended - MIN || now - slot >= LATE_LIMIT) return;
        long lastEval = NativeState.prefs(ctx).getLong(KEY_LAST_EVAL, 0);
        if (lastEval > now) lastEval = 0; // השעון הוזז אחורה
        if (slot <= lastEval) return;
        NativeState.prefs(ctx).edit().putLong(KEY_LAST_EVAL, slot).apply();

        int minuteOfDay = (int) ((slot - NativeState.dayStart(slot)) / MIN);
        if (minuteOfDay < QUIET_END || minuteOfDay > QUIET_START) return;
        if (st.isNull("blockedUntil") || slot > st.optLong("blockedUntil", 0)) return;
        JSONArray blocked = st.optJSONArray("blocked");
        if (blocked != null) {
            for (int i = 0; i < blocked.length(); i++) {
                JSONArray w = blocked.optJSONArray(i);
                if (w != null && slot >= w.optLong(0) && slot <= w.optLong(1)) return;
            }
        }
        if (!NotificationManagerCompat.from(ctx).areNotificationsEnabled()) return;
        int goal = st.optInt("goalMl", 2000);
        int total = NativeState.totalToday(ctx, st);
        double expected = goal * (double) (minuteOfDay - s.from) / (double) (s.to - s.from);
        if (!(total < expected)) return;
        long last = NativeState.lastDrink(ctx, st);
        if (last > 0 && last <= now && now - last < RECENT_DRINK) return;
        notify(ctx, total, goal);
    }

    static void ensureChannel(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null || nm.getNotificationChannel(CHANNEL) != null) return;
        NotificationChannel ch = new NotificationChannel(CHANNEL, "מים", NotificationManager.IMPORTANCE_DEFAULT);
        ch.setDescription("תזכורות שתייה");
        nm.createNotificationChannel(ch);
    }

    private static void notify(Context ctx, int total, int goal) {
        ensureChannel(ctx);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        Intent open = new Intent(ctx, MainActivity.class)
            .setAction("com.ibfix.mesiba.OPEN_WATER")
            .putExtra(MainActivity.EXTRA_ROUTE, "water")
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent content = PendingIntent.getActivity(ctx, 8002, open, flags);
        PendingIntent bottle = PendingIntent.getBroadcast(ctx, 8003, WaterActionReceiver.intent(ctx, "bottle", "notif"), flags);
        PendingIntent cup = PendingIntent.getBroadcast(ctx, 8004, WaterActionReceiver.intent(ctx, "cup", "notif"), flags);
        NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_disco)
            .setColor(0xFFFF4D8D)
            .setContentTitle("הגיע הזמן לשתות")
            .setContentText("שתית " + NativeState.liters(total) + " מתוך " + NativeState.liters(goal) + " ליטר")
            .setContentIntent(content)
            .setAutoCancel(true)
            .setGroup("mesiba_water") // קבוצה משלה: כך הכפתורים נשארים גלויים גם כשיש התראות אחרות
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .addAction(0, "בקבוק", bottle)
            .addAction(0, "כוס", cup);
        try {
            NotificationManagerCompat.from(ctx).notify(NOTIFICATION_ID, b.build());
        } catch (SecurityException ignored) {
            /* אין הרשאת התראות */
        }
    }
}
