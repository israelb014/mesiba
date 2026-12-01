package com.ibfix.mesiba;

import android.content.Context;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;
import java.util.Locale;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;

/** סנכרון קריאה בלבד מול השרת שהתקבל בחיבור. רץ רק מחוץ ל-thread הראשי. */
final class BandSync {

    static final String OK = "ok";
    static final String NETWORK = "network";
    static final String UNAUTHORIZED = "unauthorized";
    static final String NONE = "none";

    private static final String PATH = "/api/mesiba/v1/days";
    private static final int TIMEOUT_MS = 15000;
    private static final int MAX_BODY = 8 * 1024 * 1024;
    /** שני סנכרונים (מהאפליקציה ומהרקע) לעולם לא רצים יחד */
    static final Object LOCK = new Object();

    private BandSync() {}

    static final class Result {
        final String result;
        final List<String> bodies;

        Result(String result, List<String> bodies) {
            this.result = result;
            this.bodies = bodies;
        }
    }

    private static final class Unauthorized extends Exception {}

    static Result run(Context context) {
        Context ctx = context.getApplicationContext();
        synchronized (LOCK) {
            if (!BandStore.STATE_CONNECTED.equals(BandStore.state(ctx))) return new Result(NONE, new ArrayList<>());
            BandStore.Credentials cr = BandStore.credentials(ctx);
            if (cr == null) return new Result(NONE, new ArrayList<>());
            String since = BandStore.since(ctx);
            List<String> queries = new ArrayList<>();
            try {
                if (since == null) {
                    queries.add(""); // סנכרון ראשון: כל ההיסטוריה
                } else {
                    queries.add("?since=" + URLEncoder.encode(since, "UTF-8"));
                    // ובנוסף תמיד שלושת הימים האחרונים מחדש
                    SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
                    Calendar c = Calendar.getInstance();
                    String to = f.format(c.getTime());
                    c.add(Calendar.DAY_OF_MONTH, -3);
                    queries.add("?from=" + f.format(c.getTime()) + "&to=" + to);
                }
                List<String> bodies = new ArrayList<>();
                for (String q : queries) bodies.add(get(cr, q));
                String serverTime = null;
                try {
                    serverTime = new JSONObject(bodies.get(0)).optString("server_time", "");
                } catch (Exception ignored) {
                    /* נשארים עם הסמן הקודם */
                }
                BandStore.markSynced(ctx, serverTime, System.currentTimeMillis());
                return new Result(OK, bodies);
            } catch (Unauthorized e) {
                BandStore.revoke(ctx); // האסימון בוטל: נמחק, והנתונים שכבר סונכרנו נשארים
                BandWorker.cancel(ctx);
                return new Result(UNAUTHORIZED, new ArrayList<>());
            } catch (Exception e) {
                return new Result(NETWORK, new ArrayList<>()); // בשקט; ניסיון חוזר בפעם הבאה
            }
        }
    }

    private static String get(BandStore.Credentials cr, String query) throws Exception {
        URL url = new URL(cr.base + PATH + query);
        if (!"https".equalsIgnoreCase(url.getProtocol())) throw new java.io.IOException("not https");
        HttpsURLConnection conn = (HttpsURLConnection) url.openConnection();
        try {
            conn.setInstanceFollowRedirects(false); // בלי הפניות: האסימון נשלח רק לשרת שאושר
            conn.setConnectTimeout(TIMEOUT_MS);
            conn.setReadTimeout(TIMEOUT_MS);
            conn.setRequestProperty("Authorization", "Bearer " + cr.token);
            conn.setRequestProperty("Accept", "application/json");
            int code = conn.getResponseCode();
            if (code == 401) throw new Unauthorized();
            if (code != 200) throw new java.io.IOException("HTTP " + code);
            try (InputStream in = conn.getInputStream()) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] buf = new byte[32 * 1024];
                int n;
                while ((n = in.read(buf)) > 0) {
                    out.write(buf, 0, n);
                    if (out.size() > MAX_BODY) throw new java.io.IOException("body too large");
                }
                return new String(out.toByteArray(), StandardCharsets.UTF_8);
            }
        } finally {
            conn.disconnect();
        }
    }
}
