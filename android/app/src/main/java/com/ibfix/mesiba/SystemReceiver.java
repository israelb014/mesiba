package com.ibfix.mesiba;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** אתחול מכשיר, עדכון האפליקציה, שינוי שעון וחצות: מרעננים ווידג'טים ומתזמנים מחדש. */
public class SystemReceiver extends BroadcastReceiver {

    static final String ACTION_MIDNIGHT = "com.ibfix.mesiba.MIDNIGHT";

    @Override
    public void onReceive(Context context, Intent intent) {
        refreshAll(context.getApplicationContext());
    }

    static void refreshAll(Context ctx) {
        armMidnight(ctx);
        WaterReminder.schedule(ctx);
        Widgets.updateAll(ctx);
    }

    /** התראה אחת ל-00:00:05 הקרוב. */
    static void armMidnight(Context ctx) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        long now = System.currentTimeMillis();
        long next = NativeState.dayStart(NativeState.dayStart(now) + 26 * 3600000L) + 5000;
        Intent i = new Intent(ctx, SystemReceiver.class).setAction(ACTION_MIDNIGHT);
        PendingIntent pi = PendingIntent.getBroadcast(ctx, 8010, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Alarms.setExact(am, next, pi);
    }
}
