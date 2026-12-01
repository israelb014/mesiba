package com.ibfix.mesiba;

import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** רישום "בקבוק"/"כוס" מכפתור בהתראה או בווידג'ט — בלי לפתוח את האפליקציה. */
public class WaterActionReceiver extends BroadcastReceiver {

    static final String ACTION = "com.ibfix.mesiba.WATER_LOG";
    static final String EXTRA_KIND = "kind";
    static final String EXTRA_SRC = "src";

    static Intent intent(Context ctx, String kind, String src) {
        Intent i = new Intent(ctx, WaterActionReceiver.class);
        i.setAction(ACTION + "." + kind + "." + src);
        i.putExtra(EXTRA_KIND, kind);
        i.putExtra(EXTRA_SRC, src);
        return i;
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        Context ctx = context.getApplicationContext();
        String kind = intent.getStringExtra(EXTRA_KIND);
        String src = intent.getStringExtra(EXTRA_SRC);
        if (kind == null) return;
        NativeState.addPending(ctx, kind, src);
        if (!"widget".equals(src)) {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.cancel(WaterReminder.NOTIFICATION_ID);
        }
        Widgets.updateAll(ctx);
        WaterReminder.schedule(ctx);
        MesibaPlugin.emitPendingWater();
    }
}
