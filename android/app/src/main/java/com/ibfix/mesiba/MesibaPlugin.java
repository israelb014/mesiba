package com.ibfix.mesiba;

import android.Manifest;
import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.pm.PackageManager;
import android.os.Build;
import android.util.Base64;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.PowerManager;
import android.provider.Settings;
import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.lang.ref.WeakReference;
import org.json.JSONArray;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/** גשר לפעולות מערכת: סוללה, גיבוי, עדכון, מצב לווידג'ט ולתזכורות מים, שיתוף וסריקת ברקוד. */
@CapacitorPlugin(name = "Mesiba", permissions = { @Permission(alias = "camera", strings = { Manifest.permission.CAMERA }) })
public class MesibaPlugin extends Plugin {

    private static final String APK_MIME = "application/vnd.android.package-archive";

    private static WeakReference<MesibaPlugin> instance = new WeakReference<>(null);
    /** מסך יעד שהגיע לפני שה-JS האזין */
    private static String pendingRoute;

    @Override
    public void load() {
        instance = new WeakReference<>(this);
        // חיבור קיים: מוודאים שהסנכרון ברקע עדיין מתוזמן
        Context ctx = getContext().getApplicationContext();
        if (BandStore.STATE_CONNECTED.equals(BandStore.state(ctx))) BandWorker.ensure(ctx);
    }

    /** חיבור חדש, נתונים שנאספו ברקע, או אסימון שבוטל. */
    static void emitBandChanged() {
        MesibaPlugin p = instance.get();
        if (p == null) return;
        try {
            p.notifyListeners("bandChanged", new JSObject());
        } catch (Exception ignored) {
            /* ה-WebView כבר לא חי */
        }
    }

    private JSObject bandInfo(Context ctx) {
        JSObject ret = new JSObject();
        String host = BandStore.host(ctx);
        long last = BandStore.lastSyncAt(ctx);
        ret.put("state", BandStore.state(ctx));
        ret.put("host", host == null ? JSObject.NULL : host);
        ret.put("lastSyncAt", last > 0 ? last : JSObject.NULL);
        return ret;
    }

    @PluginMethod
    public void bandStatus(PluginCall call) {
        call.resolve(bandInfo(getContext().getApplicationContext()));
    }

    /** סנכרון מול השרת. ה-JS מקבל את גופי התשובה כמו שהם; האסימון לא יוצא מהצד הנייטיב. */
    @PluginMethod
    public void bandSync(PluginCall call) {
        Context ctx = getContext().getApplicationContext();
        new Thread(() -> {
            try {
                JSArray bodies = new JSArray();
                String result;
                synchronized (BandSync.LOCK) {
                    BandSync.Result r = BandSync.run(ctx);
                    result = r.result;
                    for (String b : BandStore.drainPending(ctx)) bodies.put(b); // מהרקע, הישנים קודם
                    for (String b : r.bodies) bodies.put(b);
                }
                JSObject ret = bandInfo(ctx);
                ret.put("result", result);
                ret.put("bodies", bodies);
                call.resolve(ret);
            } catch (Exception e) {
                JSObject ret = bandInfo(ctx);
                ret.put("result", BandSync.NETWORK);
                ret.put("bodies", new JSArray());
                call.resolve(ret);
            }
        }).start();
    }

    @PluginMethod
    public void bandDisconnect(PluginCall call) {
        Context ctx = getContext().getApplicationContext();
        new Thread(() -> {
            synchronized (BandSync.LOCK) {
                BandStore.disconnect(ctx);
            }
            BandWorker.cancel(ctx);
            call.resolve();
        }).start();
    }

    /** משתף טקסט פשוט דרך חלון השיתוף של אנדרואיד. */
    @PluginMethod
    public void shareText(PluginCall call) {
        String text = call.getString("text");
        if (text == null || text.isEmpty()) {
            call.reject("חסר טקסט");
            return;
        }
        try {
            String title = call.getString("title", "");
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType("text/plain");
            send.putExtra(Intent.EXTRA_TEXT, text);
            if (!title.isEmpty()) {
                send.putExtra(Intent.EXTRA_SUBJECT, title);
                send.putExtra(Intent.EXTRA_TITLE, title);
            }
            getActivity().startActivity(Intent.createChooser(send, title.isEmpty() ? null : title));
            call.resolve();
        } catch (Exception e) {
            call.reject("השיתוף נכשל", e);
        }
    }

    /** נקרא מה-receiver כששתייה נרשמה מחוץ לאפליקציה. */
    static void emitPendingWater() {
        MesibaPlugin p = instance.get();
        if (p == null) return;
        try {
            p.notifyListeners("pendingWater", new JSObject());
        } catch (Exception ignored) {
            /* ה-WebView כבר לא חי */
        }
    }

    /** נקרא מה-Activity כשהגיע intent עם מסך יעד. */
    static void deliverRoute(String route) {
        MesibaPlugin p = instance.get();
        if (p != null && p.hasListeners("route")) {
            JSObject ev = new JSObject();
            ev.put("route", route);
            p.notifyListeners("route", ev);
        } else {
            pendingRoute = route;
        }
    }

    @PluginMethod
    public void syncState(PluginCall call) {
        String json = call.getString("json");
        if (json == null) {
            call.reject("חסר מצב");
            return;
        }
        Context ctx = getContext().getApplicationContext();
        NativeState.saveState(ctx, json);
        SystemReceiver.refreshAll(ctx);
        call.resolve();
    }

    @PluginMethod
    public void drainPending(PluginCall call) {
        JSONArray arr = NativeState.drain(getContext());
        JSArray items = new JSArray();
        for (int i = 0; i < arr.length(); i++) {
            org.json.JSONObject o = arr.optJSONObject(i);
            if (o == null) continue;
            JSObject item = new JSObject();
            item.put("at", o.optLong("at"));
            item.put("ml", o.optInt("ml"));
            item.put("kind", o.optString("kind", "cup"));
            item.put("src", o.optString("src", "notif"));
            items.put(item);
        }
        JSObject ret = new JSObject();
        ret.put("items", items);
        call.resolve(ret);
    }

    @PluginMethod
    public void consumeRoute(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("route", pendingRoute == null ? JSObject.NULL : pendingRoute);
        pendingRoute = null;
        call.resolve(ret);
    }

    /** שומר תמונת PNG בזיכרון המטמון ופותח את חלון השיתוף של אנדרואיד. */
    @PluginMethod
    public void shareImage(PluginCall call) {
        String b64 = call.getString("base64");
        if (b64 == null) {
            call.reject("חסרה תמונה");
            return;
        }
        try {
            int comma = b64.indexOf(',');
            if (b64.startsWith("data:") && comma > 0) b64 = b64.substring(comma + 1);
            String name = call.getString("name", "mesiba.png").replaceAll("[^A-Za-z0-9._-]", "_");
            if (!name.endsWith(".png")) name += ".png";
            File dir = new File(getContext().getCacheDir(), "share");
            dir.mkdirs();
            File file = new File(dir, name);
            try (OutputStream out = new FileOutputStream(file)) {
                out.write(Base64.decode(b64, Base64.DEFAULT));
            }
            Uri uri = FileProvider.getUriForFile(getContext(), authority(), file);
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType("image/png");
            send.putExtra(Intent.EXTRA_STREAM, uri);
            String text = call.getString("text");
            if (text != null && !text.isEmpty()) send.putExtra(Intent.EXTRA_TEXT, text);
            send.setClipData(android.content.ClipData.newRawUri("", uri));
            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            Intent chooser = Intent.createChooser(send, null);
            chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getActivity().startActivity(chooser);
            call.resolve();
        } catch (Exception e) {
            call.reject("השיתוף נכשל", e);
        }
    }

    /** סריקת ברקוד. הרשאת המצלמה מתבקשת רק כאן, בסריקה הראשונה. */
    @PluginMethod
    public void scanBarcode(PluginCall call) {
        if (!getContext().getPackageManager().hasSystemFeature(PackageManager.FEATURE_CAMERA_ANY)) {
            resolveScan(call, null, false);
            return;
        }
        if (getPermissionState("camera") != PermissionState.GRANTED) {
            requestPermissionForAlias("camera", call, "cameraPermissionResult");
            return;
        }
        openScanner(call);
    }

    @PermissionCallback
    private void cameraPermissionResult(PluginCall call) {
        if (getPermissionState("camera") == PermissionState.GRANTED) openScanner(call);
        else resolveScan(call, null, true);
    }

    private void openScanner(PluginCall call) {
        try {
            startActivityForResult(call, new Intent(getContext(), ScannerActivity.class), "scanResult");
        } catch (Exception e) {
            resolveScan(call, null, false);
        }
    }

    @ActivityCallback
    private void scanResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Intent data = result.getData();
        String code = result.getResultCode() == Activity.RESULT_OK && data != null ? data.getStringExtra(ScannerActivity.EXTRA_CODE) : null;
        resolveScan(call, code, false);
    }

    private void resolveScan(PluginCall call, String code, boolean denied) {
        JSObject ret = new JSObject();
        ret.put("code", code == null ? JSObject.NULL : code);
        if (denied) ret.put("denied", true);
        call.resolve(ret);
    }

    /** מבקש מהמסך הראשי להוסיף ווידג'ט (חלון אישור של המערכת). */
    @PluginMethod
    public void pinWidget(PluginCall call) {
        JSObject ret = new JSObject();
        boolean supported = false;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                AppWidgetManager mgr = AppWidgetManager.getInstance(getContext());
                if (mgr != null && mgr.isRequestPinAppWidgetSupported()) {
                    Class<?> cls = "small".equals(call.getString("size", "medium")) ? InjectionWidget.class : InjectionWaterWidget.class;
                    supported = mgr.requestPinAppWidget(new ComponentName(getContext(), cls), null, null);
                }
            }
        } catch (Exception ignored) {
            /* מסך בית שלא תומך */
        }
        ret.put("supported", supported);
        call.resolve(ret);
    }

    private String authority() {
        return getContext().getPackageName() + ".fileprovider";
    }

    @PluginMethod
    public void isIgnoringBattery(PluginCall call) {
        PowerManager pm = (PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
        JSObject ret = new JSObject();
        ret.put("value", pm != null && pm.isIgnoringBatteryOptimizations(getContext().getPackageName()));
        call.resolve(ret);
    }

    @PluginMethod
    public void requestIgnoreBattery(PluginCall call) {
        Uri pkg = Uri.parse("package:" + getContext().getPackageName());
        try {
            getActivity().startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, pkg));
        } catch (Exception first) {
            try {
                getActivity().startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, pkg));
            } catch (Exception second) {
                call.reject("לא ניתן לפתוח את הגדרות הסוללה");
                return;
            }
        }
        call.resolve();
    }

    /** פותח את חלון "שמירה בשם" של אנדרואיד וכותב את הקובץ למקום שנבחר. */
    @PluginMethod
    public void saveFile(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(call.getString("mime", "application/json"));
        intent.putExtra(Intent.EXTRA_TITLE, call.getString("name", "mesiba-backup.json"));
        try {
            startActivityForResult(call, intent, "saveFileResult");
        } catch (Exception e) {
            call.reject("לא ניתן לפתוח את חלון השמירה", e);
        }
    }

    @ActivityCallback
    private void saveFileResult(PluginCall call, ActivityResult result) {
        JSObject ret = new JSObject();
        Intent data = result.getData();
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || data == null || data.getData() == null) {
            ret.put("saved", false);
            call.resolve(ret);
            return;
        }
        try (OutputStream out = getContext().getContentResolver().openOutputStream(data.getData(), "wt")) {
            if (out == null) throw new Exception("no stream");
            out.write(call.getString("content", "").getBytes(StandardCharsets.UTF_8));
            ret.put("saved", true);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("שמירת הקובץ נכשלה", e);
        }
    }

    @PluginMethod
    public void installApk(PluginCall call) {
        String url = call.getString("url");
        if (url == null || !url.startsWith("https://")) {
            call.reject("כתובת לא תקינה");
            return;
        }
        new Thread(() -> {
            HttpURLConnection conn = null;
            try {
                File dir = new File(getContext().getCacheDir(), "updates");
                dir.mkdirs();
                File file = new File(dir, "mesiba.apk");
                conn = (HttpURLConnection) new URL(url).openConnection();
                conn.setInstanceFollowRedirects(true);
                conn.setConnectTimeout(20000);
                conn.setReadTimeout(30000);
                conn.setRequestProperty("Accept", "application/octet-stream");
                int code = conn.getResponseCode();
                if (code < 200 || code >= 300) throw new Exception("HTTP " + code);
                long total = conn.getContentLengthLong();
                long done = 0;
                int lastPercent = -1;
                try (InputStream in = conn.getInputStream(); OutputStream out = new FileOutputStream(file)) {
                    byte[] buf = new byte[64 * 1024];
                    int n;
                    while ((n = in.read(buf)) > 0) {
                        out.write(buf, 0, n);
                        done += n;
                        if (total > 0) {
                            int percent = (int) (done * 100 / total);
                            if (percent != lastPercent) {
                                lastPercent = percent;
                                JSObject ev = new JSObject();
                                ev.put("percent", percent);
                                notifyListeners("downloadProgress", ev);
                            }
                        }
                    }
                }
                if (total > 0 && done != total) throw new Exception("incomplete download");
                Uri uri = FileProvider.getUriForFile(getContext(), authority(), file);
                Intent install = new Intent(Intent.ACTION_VIEW);
                install.setDataAndType(uri, APK_MIME);
                install.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(install);
                call.resolve();
            } catch (Exception e) {
                call.reject("ההורדה נכשלה", e);
            } finally {
                if (conn != null) conn.disconnect();
            }
        }).start();
    }
}
