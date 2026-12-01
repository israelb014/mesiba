package com.ibfix.mesiba;

import android.content.Context;
import android.content.SharedPreferences;
import java.util.Calendar;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/** מצב משותף בין ה-JS לקוד הנייטיב: תמונת מצב ורשימת שתיות שנרשמו מחוץ לאפליקציה. */
final class NativeState {

    static final String PREFS = "mesiba";
    static final String KEY_STATE = "state";
    static final String KEY_PENDING = "pending";
    private static final Object LOCK = new Object();

    private NativeState() {}

    static SharedPreferences prefs(Context ctx) {
        return ctx.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /** תמונת המצב האחרונה, או null אם האפליקציה עוד לא נפתחה. */
    static JSONObject state(Context ctx) {
        String raw = prefs(ctx).getString(KEY_STATE, null);
        if (raw == null) return null;
        try {
            return new JSONObject(raw);
        } catch (Exception e) {
            return null;
        }
    }

    static void saveState(Context ctx, String json) {
        prefs(ctx).edit().putString(KEY_STATE, json).commit();
    }

    static JSONArray pending(Context ctx) {
        try {
            return new JSONArray(prefs(ctx).getString(KEY_PENDING, "[]"));
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    /** רושם שתייה (בקבוק/כוס) לרשימת ההמתנה. מחזיר את הכמות במ"ל. */
    static int addPending(Context ctx, String kind, String src) {
        synchronized (LOCK) {
            JSONObject st = state(ctx);
            boolean bottle = "bottle".equals(kind);
            int ml = bottle ? 700 : 200;
            if (st != null) ml = st.optInt(bottle ? "bottleMl" : "cupMl", ml);
            try {
                JSONArray arr = pending(ctx);
                JSONObject o = new JSONObject();
                o.put("at", System.currentTimeMillis());
                o.put("ml", ml);
                o.put("kind", bottle ? "bottle" : "cup");
                o.put("src", "widget".equals(src) ? "widget" : "notif");
                arr.put(o);
                prefs(ctx).edit().putString(KEY_PENDING, arr.toString()).commit();
            } catch (Exception ignored) {
                /* JSON פשוט — לא אמור להיכשל */
            }
            return ml;
        }
    }

    static JSONArray drain(Context ctx) {
        synchronized (LOCK) {
            JSONArray arr = pending(ctx);
            prefs(ctx).edit().putString(KEY_PENDING, "[]").commit();
            return arr;
        }
    }

    static String dayKey(long ms) {
        Calendar c = Calendar.getInstance();
        c.setTimeInMillis(ms);
        return String.format(Locale.US, "%04d-%02d-%02d", c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH));
    }

    /** תחילת היום המקומי (00:00) של הרגע הנתון. */
    static long dayStart(long ms) {
        Calendar c = Calendar.getInstance();
        c.setTimeInMillis(ms);
        c.set(Calendar.HOUR_OF_DAY, 0);
        c.set(Calendar.MINUTE, 0);
        c.set(Calendar.SECOND, 0);
        c.set(Calendar.MILLISECOND, 0);
        return c.getTimeInMillis();
    }

    /** ימים שלמים בין שני מפתחות יום (b פחות a); MIN_VALUE אם אחד מהם לא תקין. */
    static int diffDays(String a, String b) {
        long da = parseDay(a), db = parseDay(b);
        if (da < 0 || db < 0) return Integer.MIN_VALUE;
        return (int) Math.round((db - da) / 86400000.0);
    }

    private static long parseDay(String k) {
        try {
            String[] p = k.split("-");
            Calendar c = Calendar.getInstance(java.util.TimeZone.getTimeZone("UTC"));
            c.clear();
            c.set(Integer.parseInt(p[0]), Integer.parseInt(p[1]) - 1, Integer.parseInt(p[2]));
            return c.getTimeInMillis();
        } catch (Exception e) {
            return -1;
        }
    }

    /** סך המים של היום במ"ל: מה שה-JS כבר יודע + מה שנרשם מההתראה/ווידג'ט. */
    static int totalToday(Context ctx, JSONObject st) {
        String today = dayKey(System.currentTimeMillis());
        int total = 0;
        if (st != null && today.equals(st.optString("day"))) total += st.optInt("waterMl", 0);
        JSONArray arr = pending(ctx);
        for (int i = 0; i < arr.length(); i++) {
            JSONObject o = arr.optJSONObject(i);
            if (o != null && today.equals(dayKey(o.optLong("at")))) total += o.optInt("ml", 0);
        }
        return total;
    }

    static long lastDrink(Context ctx, JSONObject st) {
        long last = st != null && !st.isNull("lastDrinkAt") ? st.optLong("lastDrinkAt", 0) : 0;
        JSONArray arr = pending(ctx);
        for (int i = 0; i < arr.length(); i++) {
            JSONObject o = arr.optJSONObject(i);
            if (o != null) last = Math.max(last, o.optLong("at", 0));
        }
        return last;
    }

    static String liters(int ml) {
        return String.format(Locale.US, "%.1f", ml / 1000.0);
    }
}
