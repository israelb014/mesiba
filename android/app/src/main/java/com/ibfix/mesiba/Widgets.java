package com.ibfix.mesiba;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONObject;

/** ציור ועדכון של שני הווידג'טים (קטן: זריקה; בינוני: זריקה + מים). */
final class Widgets {

    private static final int PINK = 0xFFFF4D8D;
    private static final int ORANGE = 0xFFFF9A3D;
    private static final int CREAM = 0xFFFBEFE3;
    private static final int MUTED = 0xB3FBEFE3;
    private static final int TRACK = 0x12FFFFFF;

    private Widgets() {}

    static void updateAll(Context context) {
        Context ctx = context.getApplicationContext();
        try {
            AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
            if (mgr == null) return;
            int[] small = mgr.getAppWidgetIds(new ComponentName(ctx, InjectionWidget.class));
            int[] medium = mgr.getAppWidgetIds(new ComponentName(ctx, InjectionWaterWidget.class));
            if (small.length == 0 && medium.length == 0) return;
            JSONObject st = NativeState.state(ctx);
            if (small.length > 0) mgr.updateAppWidget(small, small(ctx, st));
            if (medium.length > 0) mgr.updateAppWidget(medium, medium(ctx, st));
        } catch (Exception ignored) {
            /* ווידג'ט לא מעודכן עדיף על קריסה של receiver */
        }
    }

    private static PendingIntent openApp(Context ctx) {
        Intent i = new Intent(ctx, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(ctx, 8020, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** מצב הזריקה כפי שמוצג בטבעת. */
    private static final class Inj {
        boolean ok;
        int days;
        float progress;
        String big, small, desc, side = "", dose = "";
    }

    private static Inj inj(JSONObject st) {
        Inj r = new Inj();
        JSONObject j = st == null ? null : st.optJSONObject("inj");
        if (j == null) return r;
        String next = j.optString("next", "");
        int days = NativeState.diffDays(NativeState.dayKey(System.currentTimeMillis()), next);
        if (days == Integer.MIN_VALUE) return r;
        r.ok = true;
        r.days = days;
        r.side = j.optString("side", "");
        r.dose = j.optString("dose", "");
        int total = 7;
        if (!j.isNull("last")) {
            int t = NativeState.diffDays(j.optString("last", ""), next);
            if (t != Integer.MIN_VALUE && t > 0) total = t;
        }
        r.progress = days <= 0 ? 1f : Math.max(0.03f, Math.min(1f, 1f - (float) days / total));
        if (days < 0) {
            r.big = "באיחור";
            r.small = -days == 1 ? "של יום אחד" : "של " + (-days) + " ימים";
            r.desc = "זריקה באיחור";
        } else if (days == 0) {
            r.big = "היום";
            r.small = "יום זריקה";
            r.desc = "היום יום זריקה";
        } else if (days == 1) {
            r.big = "1";
            r.small = "יום לזריקה";
            r.desc = "עוד יום אחד לזריקה";
        } else {
            r.big = String.valueOf(days);
            r.small = "ימים לזריקה";
            r.desc = "עוד " + days + " ימים לזריקה";
        }
        return r;
    }

    private static RemoteViews small(Context ctx, JSONObject st) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_small);
        v.setOnClickPendingIntent(R.id.widget_root, openApp(ctx));
        Inj i = inj(st);
        v.setViewVisibility(R.id.widget_empty, i.ok ? View.GONE : View.VISIBLE);
        v.setViewVisibility(R.id.widget_ring, i.ok ? View.VISIBLE : View.GONE);
        if (i.ok) {
            v.setImageViewBitmap(R.id.widget_ring, ring(ctx, 132, i, true));
            v.setContentDescription(R.id.widget_ring, i.desc);
        }
        return v;
    }

    /** בינוני: פריסה קומפקטית לתא נמוך, ופריסה גדולה יותר כשיש גובה (אנדרואיד 12 ומעלה בוחר לפי הגודל בפועל). */
    private static RemoteViews medium(Context ctx, JSONObject st) {
        RemoteViews compact = medium(ctx, st, R.layout.widget_medium, 96);
        if (android.os.Build.VERSION.SDK_INT < android.os.Build.VERSION_CODES.S) return compact;
        java.util.Map<android.util.SizeF, RemoteViews> bySize = new java.util.HashMap<>();
        bySize.put(new android.util.SizeF(200f, 90f), compact);
        bySize.put(new android.util.SizeF(200f, 168f), medium(ctx, st, R.layout.widget_medium_tall, 132));
        return new RemoteViews(bySize);
    }

    private static RemoteViews medium(Context ctx, JSONObject st, int layout, int ringDp) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), layout);
        v.setOnClickPendingIntent(R.id.widget_root, openApp(ctx));
        Inj i = inj(st);
        v.setViewVisibility(R.id.widget_empty, i.ok ? View.GONE : View.VISIBLE);
        v.setViewVisibility(R.id.widget_content, i.ok ? View.VISIBLE : View.GONE);
        if (!i.ok) return v;
        v.setImageViewBitmap(R.id.widget_ring, ring(ctx, ringDp, i, false));
        v.setContentDescription(R.id.widget_ring, i.desc);
        String side = i.side.isEmpty() ? "" : "צד " + i.side;
        String line = side.isEmpty() ? i.dose : i.dose.isEmpty() ? side : side + " · " + i.dose;
        v.setTextViewText(R.id.widget_side, line);
        int goal = Math.max(1, st.optInt("goalMl", 2000));
        int total = NativeState.totalToday(ctx, st);
        v.setTextViewText(R.id.widget_water, NativeState.liters(total) + " / " + NativeState.liters(goal) + " ליטר");
        v.setImageViewBitmap(R.id.widget_bar, bar(ctx, Math.min(1f, (float) total / goal)));
        v.setContentDescription(R.id.widget_bar, "מים: " + NativeState.liters(total) + " מתוך " + NativeState.liters(goal) + " ליטר");
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        v.setOnClickPendingIntent(R.id.widget_bottle, PendingIntent.getBroadcast(ctx, 8021, WaterActionReceiver.intent(ctx, "bottle", "widget"), flags));
        v.setOnClickPendingIntent(R.id.widget_cup, PendingIntent.getBroadcast(ctx, 8022, WaterActionReceiver.intent(ctx, "cup", "widget"), flags));
        return v;
    }

    private static Shader gradient(float w, float h) {
        return new LinearGradient(0, 0, w, h, PINK, ORANGE, Shader.TileMode.CLAMP);
    }

    /** טבעת ימים לזריקה עם הטקסט במרכז. */
    private static Bitmap ring(Context ctx, int dp, Inj i, boolean withLabel) {
        float density = Math.min(3f, ctx.getResources().getDisplayMetrics().density);
        int size = Math.round(dp * density);
        Bitmap bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(bmp);
        float stroke = size * 0.095f;
        float pad = stroke / 2f + size * 0.02f;
        RectF box = new RectF(pad, pad, size - pad, size - pad);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(stroke);
        p.setColor(TRACK);
        c.drawOval(box, p);
        p.setShader(gradient(size, size));
        p.setStrokeCap(Paint.Cap.ROUND);
        p.setColor(0xFFFFFFFF);
        c.drawArc(box, -90f, 360f * i.progress, false, p);

        Paint t = new Paint(Paint.ANTI_ALIAS_FLAG);
        t.setTextAlign(Paint.Align.CENTER);
        t.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.BOLD));
        t.setColor(i.days < 0 ? 0xFFFF7A6A : CREAM);
        boolean number = i.days > 0;
        float inner = size - 2 * (pad + stroke);
        float bigSize = number ? size * 0.34f : size * 0.2f;
        t.setTextSize(bigSize);
        while (t.measureText(i.big) > inner * 0.92f && bigSize > 8) {
            bigSize *= 0.92f;
            t.setTextSize(bigSize);
        }
        float cx = size / 2f;
        if (withLabel) {
            float bigY = size * (number ? 0.53f : 0.5f);
            c.drawText(i.big, cx, bigY, t);
            t.setTypeface(Typeface.DEFAULT);
            t.setColor(MUTED);
            float smallSize = size * 0.095f;
            t.setTextSize(smallSize);
            while (t.measureText(i.small) > inner * 0.9f && smallSize > 6) {
                smallSize *= 0.92f;
                t.setTextSize(smallSize);
            }
            c.drawText(i.small, cx, bigY + size * 0.15f, t);
        } else {
            String small = number ? (i.days == 1 ? "יום" : "ימים") : "";
            if (small.isEmpty()) {
                c.drawText(i.big, cx, size * 0.5f - (t.ascent() + t.descent()) / 2f, t);
            } else {
                c.drawText(i.big, cx, size * 0.55f, t);
                t.setTypeface(Typeface.DEFAULT);
                t.setColor(MUTED);
                t.setTextSize(size * 0.13f);
                c.drawText(small, cx, size * 0.73f, t);
            }
        }
        return bmp;
    }

    /** פס התקדמות מים; מתמלא מימין לשמאל. */
    private static Bitmap bar(Context ctx, float progress) {
        int w = 480, h = 20;
        Bitmap bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(bmp);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setColor(0x1FFFFFFF);
        float r = h / 2f;
        c.drawRoundRect(new RectF(0, 0, w, h), r, r, p);
        if (progress > 0) {
            float fill = Math.max(h, w * progress);
            p.setShader(gradient(w, h));
            p.setColor(0xFFFFFFFF);
            c.drawRoundRect(new RectF(w - fill, 0, w, h), r, r, p);
        }
        return bmp;
    }
}
