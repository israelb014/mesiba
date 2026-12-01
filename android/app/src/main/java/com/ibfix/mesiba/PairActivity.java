package com.ibfix.mesiba;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Typeface;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.net.URL;

/** מסך אישור החיבור לצמיד. נפתח מהאפליקציה האחרת; שום דבר לא נשמר לפני לחיצה על "חיבור". */
public class PairActivity extends Activity {

    static final String ACTION = "com.ibfix.mesiba.PAIR";
    private static final int CREAM = 0xFFFBEFE3;
    private static final int MUTED = 0x9EFBEFE3;
    private static final int GOLD = 0xFFF5C56B;

    private String base;
    private String token;
    private String host;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setStatusBarColor(0xFF1A0F1F);
        getWindow().setNavigationBarColor(0xFF1A0F1F);
        boolean valid = read(getIntent());
        setContentView(valid ? confirmView() : invalidView());
    }

    /** אימות: אסימון לא ריק, וכתובת https תקינה עם שם שרת. */
    private boolean read(Intent intent) {
        if (intent == null || !ACTION.equals(intent.getAction())) return false;
        String t = intent.getStringExtra("token");
        String b = intent.getStringExtra("base");
        if (t == null || b == null) return false;
        t = t.trim();
        b = b.trim();
        if (t.isEmpty() || t.length() > 4096 || b.length() > 2048) return false;
        if (!b.regionMatches(true, 0, "https://", 0, 8)) return false;
        try {
            URL u = new URL(b);
            if (!"https".equalsIgnoreCase(u.getProtocol())) return false;
            String h = u.getHost();
            if (h == null || h.isEmpty() || u.getUserInfo() != null || u.getQuery() != null || u.getRef() != null) return false;
            String path = u.getPath() == null ? "" : u.getPath();
            while (path.endsWith("/")) path = path.substring(0, path.length() - 1);
            base = "https://" + h.toLowerCase(java.util.Locale.US) + (u.getPort() > 0 ? ":" + u.getPort() : "") + path;
            host = h.toLowerCase(java.util.Locale.US);
            token = t;
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    private int dp(float v) {
        return Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics()));
    }

    private TextView text(String s, float sp, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        t.setTextColor(color);
        t.setGravity(Gravity.CENTER);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        return t;
    }

    private TextView button(int id, String label, boolean primary) {
        TextView b = text(label, primary ? 22 : 18, primary ? 0xFFFFF8EF : CREAM, true);
        b.setId(id);
        b.setBackgroundResource(primary ? R.drawable.pair_btn : R.drawable.pair_btn_ghost);
        b.setClickable(true);
        b.setFocusable(true);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(primary ? 64 : 54));
        lp.topMargin = dp(12);
        b.setLayoutParams(lp);
        return b;
    }

    private LinearLayout root() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER_VERTICAL);
        root.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        root.setBackgroundColor(0xFF1A0F1F);
        root.setPadding(dp(24), dp(48), dp(24), dp(32));
        return root;
    }

    private View confirmView() {
        LinearLayout root = root();
        root.addView(text("לחבר את הצמיד?", 30, CREAM, true));
        TextView why = text("האפליקציה תקרא נתוני צעדים, שינה, דופק ואימונים מהשרת:", 17, MUTED, false);
        why.setPadding(0, dp(14), 0, dp(14));
        root.addView(why);
        TextView h = text(host, 19, GOLD, true);
        h.setTextDirection(View.TEXT_DIRECTION_LTR);
        h.setBackgroundResource(R.drawable.pair_card);
        h.setPadding(dp(16), dp(18), dp(16), dp(18));
        root.addView(h);
        TextView note = text("קריאה בלבד. אפשר לנתק בכל רגע מההגדרות.", 15, MUTED, false);
        note.setPadding(0, dp(14), 0, dp(20));
        root.addView(note);
        TextView ok = button(R.id.pair_confirm, "חיבור", true);
        ok.setOnClickListener((v) -> confirm());
        root.addView(ok);
        TextView cancel = button(R.id.pair_cancel, "ביטול", false);
        cancel.setOnClickListener((v) -> finish());
        root.addView(cancel);
        return root;
    }

    private View invalidView() {
        LinearLayout root = root();
        root.addView(text("קישור החיבור לא תקין", 26, CREAM, true));
        TextView close = button(R.id.pair_cancel, "סגירה", false);
        ((LinearLayout.LayoutParams) close.getLayoutParams()).topMargin = dp(28);
        close.setOnClickListener((v) -> finish());
        root.addView(close);
        return root;
    }

    private void confirm() {
        try {
            synchronized (BandSync.LOCK) {
                BandStore.save(this, base, token, host);
            }
        } catch (Exception e) {
            setContentView(invalidView());
            return;
        }
        BandWorker.ensure(this);
        BandWorker.syncSoon(this);
        MesibaPlugin.emitBandChanged();
        Intent open = new Intent(this, MainActivity.class)
            .putExtra(MainActivity.EXTRA_ROUTE, "body")
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        startActivity(open);
        finish();
    }
}
