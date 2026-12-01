package com.ibfix.mesiba;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;

/** ווידג'ט קטן 2x2: טבעת ימים לזריקה. */
public class InjectionWidget extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        Widgets.updateAll(context);
    }

    @Override
    public void onEnabled(Context context) {
        SystemReceiver.armMidnight(context.getApplicationContext());
    }
}
