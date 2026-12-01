package com.ibfix.mesiba;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONArray;
import org.json.JSONObject;

/** מצב החיבור לצמיד. כתובת השרת והאסימון נשמרים מוצפנים במפתח שב-Android Keystore. */
final class BandStore {

    static final String STATE_NONE = "none";
    static final String STATE_CONNECTED = "connected";
    static final String STATE_REVOKED = "revoked";

    private static final String PREFS = "mesiba_band"; // מוחרג מהגיבוי האוטומטי (res/xml)
    private static final String KEY_ALIAS = "mesiba_band";
    private static final String KEYSTORE = "AndroidKeyStore";
    private static final String K_BLOB = "blob";
    private static final String K_STATE = "state";
    private static final String K_HOST = "host";
    private static final String K_SINCE = "since";
    private static final String K_LAST = "lastSyncAt";
    private static final String PENDING_FILE = "band_pending.json";
    private static final int MAX_PENDING = 40;
    private static final long MAX_PENDING_BYTES = 4L * 1024 * 1024;

    private BandStore() {}

    static final class Credentials {
        final String base;
        final String token;

        Credentials(String base, String token) {
            this.base = base;
            this.token = token;
        }
    }

    private static SharedPreferences prefs(Context ctx) {
        return ctx.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private static SecretKey key(boolean create) throws Exception {
        KeyStore ks = KeyStore.getInstance(KEYSTORE);
        ks.load(null);
        KeyStore.Entry e = ks.getEntry(KEY_ALIAS, null);
        if (e instanceof KeyStore.SecretKeyEntry) return ((KeyStore.SecretKeyEntry) e).getSecretKey();
        if (!create) return null;
        KeyGenerator gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE);
        gen.init(
            new KeyGenParameterSpec.Builder(KEY_ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build()
        );
        return gen.generateKey();
    }

    /** שומר חיבור חדש: מוחק סמן סנכרון וגופים ממתינים קודמים. */
    static synchronized void save(Context ctx, String base, String token, String host) throws Exception {
        JSONObject o = new JSONObject();
        o.put("base", base);
        o.put("token", token);
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.ENCRYPT_MODE, key(true)); // ה-IV נוצר אקראית בכל הצפנה
        byte[] ct = c.doFinal(o.toString().getBytes(StandardCharsets.UTF_8));
        String blob = Base64.encodeToString(c.getIV(), Base64.NO_WRAP) + ":" + Base64.encodeToString(ct, Base64.NO_WRAP);
        prefs(ctx).edit().putString(K_BLOB, blob).putString(K_STATE, STATE_CONNECTED).putString(K_HOST, host).remove(K_SINCE).remove(K_LAST).commit();
        clearPending(ctx);
    }

    static synchronized Credentials credentials(Context ctx) {
        String blob = prefs(ctx).getString(K_BLOB, null);
        if (blob == null) return null;
        try {
            int i = blob.indexOf(':');
            byte[] iv = Base64.decode(blob.substring(0, i), Base64.NO_WRAP);
            byte[] ct = Base64.decode(blob.substring(i + 1), Base64.NO_WRAP);
            SecretKey k = key(false);
            if (k == null) return null;
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.DECRYPT_MODE, k, new GCMParameterSpec(128, iv));
            JSONObject o = new JSONObject(new String(c.doFinal(ct), StandardCharsets.UTF_8));
            String base = o.optString("base", "");
            String token = o.optString("token", "");
            if (base.isEmpty() || token.isEmpty()) return null;
            return new Credentials(base, token);
        } catch (Exception e) {
            return null; // מפתח שאבד (למשל אחרי שחזור מכשיר) = אין חיבור
        }
    }

    private static void deleteSecret(Context ctx) {
        prefs(ctx).edit().remove(K_BLOB).commit();
        try {
            KeyStore ks = KeyStore.getInstance(KEYSTORE);
            ks.load(null);
            ks.deleteEntry(KEY_ALIAS);
        } catch (Exception ignored) {
            /* המפתח כבר לא קיים */
        }
    }

    /** השרת החזיר 401: האסימון נמחק, סמן הסנכרון והזמן האחרון נשארים. */
    static synchronized void revoke(Context ctx) {
        deleteSecret(ctx);
        prefs(ctx).edit().putString(K_STATE, STATE_REVOKED).commit();
    }

    /** ניתוק יזום: הכול נמחק. */
    static synchronized void disconnect(Context ctx) {
        deleteSecret(ctx);
        prefs(ctx).edit().clear().commit();
        clearPending(ctx);
    }

    static String state(Context ctx) {
        String s = prefs(ctx).getString(K_STATE, STATE_NONE);
        if (STATE_CONNECTED.equals(s) && prefs(ctx).getString(K_BLOB, null) == null) return STATE_NONE;
        return s == null ? STATE_NONE : s;
    }

    static String host(Context ctx) {
        return prefs(ctx).getString(K_HOST, null);
    }

    static String since(Context ctx) {
        return prefs(ctx).getString(K_SINCE, null);
    }

    /** 0 = עוד לא היה סנכרון */
    static long lastSyncAt(Context ctx) {
        return prefs(ctx).getLong(K_LAST, 0);
    }

    static void markSynced(Context ctx, String since, long at) {
        SharedPreferences.Editor e = prefs(ctx).edit().putLong(K_LAST, at);
        if (since != null && !since.isEmpty()) e.putString(K_SINCE, since);
        e.commit();
    }

    // ----- גופי תשובה שנאספו ברקע ומחכים ל-JS -----

    private static File pendingFile(Context ctx) {
        return new File(ctx.getApplicationContext().getNoBackupFilesDir(), PENDING_FILE);
    }

    private static JSONArray readPending(Context ctx) {
        File f = pendingFile(ctx);
        if (!f.exists()) return new JSONArray();
        try (FileInputStream in = new FileInputStream(f)) {
            byte[] buf = new byte[(int) f.length()];
            int off = 0;
            int n;
            while (off < buf.length && (n = in.read(buf, off, buf.length - off)) > 0) off += n;
            return new JSONArray(new String(buf, 0, off, StandardCharsets.UTF_8));
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    private static void writePending(Context ctx, JSONArray arr) {
        try (FileOutputStream out = new FileOutputStream(pendingFile(ctx))) {
            out.write(arr.toString().getBytes(StandardCharsets.UTF_8));
        } catch (Exception ignored) {
            /* בפעם הבאה ייאסף שוב */
        }
    }

    static synchronized void addPending(Context ctx, java.util.List<String> bodies) {
        JSONArray arr = readPending(ctx);
        for (String b : bodies) arr.put(b);
        // תקרה: לכל היותר 40 גופים ו-4MB, הישנים נזרקים ראשונים
        java.util.ArrayList<String> list = new java.util.ArrayList<>();
        for (int i = 0; i < arr.length(); i++) list.add(arr.optString(i, ""));
        long total = 0;
        for (String s : list) total += s.length();
        while (list.size() > 1 && (list.size() > MAX_PENDING || total > MAX_PENDING_BYTES)) total -= list.remove(0).length();
        writePending(ctx, new JSONArray(list));
    }

    static synchronized java.util.List<String> drainPending(Context ctx) {
        JSONArray arr = readPending(ctx);
        java.util.ArrayList<String> list = new java.util.ArrayList<>();
        for (int i = 0; i < arr.length(); i++) list.add(arr.optString(i, ""));
        clearPending(ctx);
        return list;
    }

    static synchronized void clearPending(Context ctx) {
        File f = pendingFile(ctx);
        if (f.exists()) f.delete();
    }
}
