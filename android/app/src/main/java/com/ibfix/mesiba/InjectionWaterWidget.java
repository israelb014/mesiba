package com.ibfix.mesiba;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;

/** ווידג'ט בינוני 4x2: ימים לזריקה, צד, מים ושני כפתורי רישום. */
public class InjectionWaterWidget extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        Widgets.updateAll(context);
    }

    @Override
    public void onEnabled(Context context) {
        SystemReceiver.armMidnight(context.getApplicationContext());
    }
}
