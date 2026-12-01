package com.ibfix.mesiba;

import android.content.Intent;
import android.graphics.Color;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.ImageButton;
import android.widget.TextView;
import androidx.appcompat.app.AppCompatActivity;
import androidx.camera.core.CameraSelector;
import androidx.camera.core.ImageAnalysis;
import androidx.camera.core.ImageProxy;
import androidx.camera.core.Preview;
import androidx.camera.lifecycle.ProcessCameraProvider;
import androidx.camera.view.PreviewView;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.google.common.util.concurrent.ListenableFuture;
import com.google.zxing.BarcodeFormat;
import com.google.zxing.BinaryBitmap;
import com.google.zxing.DecodeHintType;
import com.google.zxing.MultiFormatReader;
import com.google.zxing.PlanarYUVLuminanceSource;
import com.google.zxing.Result;
import com.google.zxing.common.HybridBinarizer;
import java.nio.ByteBuffer;
import java.util.Arrays;
import java.util.EnumMap;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** מסך סריקת ברקוד: מצלמה אחורית + ZXing. מחזיר את הספרות ב-extra בשם "code". */
public class ScannerActivity extends AppCompatActivity {

    static final String EXTRA_CODE = "code";

    private ExecutorService executor;
    private MultiFormatReader reader;
    private volatile boolean done;

    private int dp(float v) {
        return Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics()));
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#1A0F1F"));
        root.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);

        PreviewView preview = new PreviewView(this);
        root.addView(preview, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));

        View frame = new View(this);
        frame.setBackgroundResource(R.drawable.scan_frame);
        FrameLayout.LayoutParams fp = new FrameLayout.LayoutParams(dp(280), dp(170), Gravity.CENTER);
        root.addView(frame, fp);

        TextView title = new TextView(this);
        title.setText(R.string.scan_title);
        title.setTextColor(Color.parseColor("#FBEFE3"));
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 22);
        title.setTypeface(title.getTypeface(), android.graphics.Typeface.BOLD);
        title.setGravity(Gravity.CENTER);
        FrameLayout.LayoutParams tp = new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, dp(56), Gravity.TOP);
        root.addView(title, tp);

        ImageButton close = new ImageButton(this);
        close.setImageResource(R.drawable.ic_close);
        close.setBackgroundColor(Color.TRANSPARENT);
        close.setContentDescription(getString(R.string.scan_close));
        close.setOnClickListener((v) -> finishWith(null));
        FrameLayout.LayoutParams cp = new FrameLayout.LayoutParams(dp(56), dp(56), Gravity.TOP | Gravity.START);
        root.addView(close, cp);

        TextView hint = new TextView(this);
        hint.setText(R.string.scan_hint);
        hint.setTextColor(Color.parseColor("#FBEFE3"));
        hint.setTextSize(TypedValue.COMPLEX_UNIT_SP, 17);
        hint.setGravity(Gravity.CENTER);
        hint.setShadowLayer(8, 0, 0, Color.BLACK);
        FrameLayout.LayoutParams hp = new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM);
        hp.bottomMargin = dp(72);
        root.addView(hint, hp);

        setContentView(root);
        ViewCompat.setOnApplyWindowInsetsListener(root, (v, insets) -> {
            Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            tp.topMargin = bars.top;
            cp.topMargin = bars.top;
            hp.bottomMargin = dp(72) + bars.bottom;
            title.setLayoutParams(tp);
            close.setLayoutParams(cp);
            hint.setLayoutParams(hp);
            return insets;
        });

        executor = Executors.newSingleThreadExecutor();
        Map<DecodeHintType, Object> hints = new EnumMap<>(DecodeHintType.class);
        hints.put(
            DecodeHintType.POSSIBLE_FORMATS,
            Arrays.asList(BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E, BarcodeFormat.CODE_128)
        );
        hints.put(DecodeHintType.TRY_HARDER, Boolean.TRUE);
        reader = new MultiFormatReader();
        reader.setHints(hints);
        startCamera(preview);
    }

    private void startCamera(PreviewView view) {
        ListenableFuture<ProcessCameraProvider> future = ProcessCameraProvider.getInstance(this);
        future.addListener(
            () -> {
                try {
                    ProcessCameraProvider provider = future.get();
                    Preview preview = new Preview.Builder().build();
                    preview.setSurfaceProvider(view.getSurfaceProvider());
                    ImageAnalysis analysis = new ImageAnalysis.Builder().setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST).build();
                    analysis.setAnalyzer(executor, this::analyze);
                    CameraSelector selector = provider.hasCamera(CameraSelector.DEFAULT_BACK_CAMERA)
                        ? CameraSelector.DEFAULT_BACK_CAMERA
                        : CameraSelector.DEFAULT_FRONT_CAMERA;
                    provider.unbindAll();
                    provider.bindToLifecycle(this, selector, preview, analysis);
                } catch (Exception e) {
                    // אין מצלמה או שהיא לא נפתחה — חוזרים בלי קוד, וה-JS מציע הקלדה ידנית
                    finishWith(null);
                }
            },
            ContextCompat.getMainExecutor(this)
        );
    }

    /** מפענח את ערוץ הבהירות של הפריים, גם כמו שהוא וגם מסובב ב-90 מעלות (ברקוד חד-ממדי). */
    private void analyze(ImageProxy proxy) {
        try {
            if (done) return;
            ImageProxy.PlaneProxy plane = proxy.getPlanes()[0];
            int w = proxy.getWidth(), h = proxy.getHeight();
            int rowStride = plane.getRowStride(), pixelStride = plane.getPixelStride();
            ByteBuffer buf = plane.getBuffer();
            byte[] y = new byte[w * h];
            byte[] row = new byte[rowStride];
            for (int r = 0; r < h; r++) {
                buf.position(r * rowStride);
                int len = Math.min(rowStride, buf.remaining());
                buf.get(row, 0, len);
                if (pixelStride == 1) {
                    System.arraycopy(row, 0, y, r * w, Math.min(w, len));
                } else {
                    for (int c = 0; c < w && c * pixelStride < len; c++) y[r * w + c] = row[c * pixelStride];
                }
            }
            String code = decode(y, w, h);
            if (code == null) {
                byte[] rot = new byte[w * h];
                for (int r = 0; r < h; r++) for (int c = 0; c < w; c++) rot[c * h + (h - 1 - r)] = y[r * w + c];
                code = decode(rot, h, w);
            }
            if (code != null) {
                String found = code;
                runOnUiThread(() -> finishWith(found));
            }
        } catch (Exception ignored) {
            /* פריים בעייתי — ממשיכים לבא */
        } finally {
            proxy.close();
        }
    }

    private String decode(byte[] data, int w, int h) {
        try {
            PlanarYUVLuminanceSource src = new PlanarYUVLuminanceSource(data, w, h, 0, 0, w, h, false);
            Result r = reader.decodeWithState(new BinaryBitmap(new HybridBinarizer(src)));
            String text = r == null ? null : r.getText();
            return text != null && text.matches("\\d{6,14}") ? text : null;
        } catch (Exception e) {
            return null;
        } finally {
            reader.reset();
        }
    }

    private void finishWith(String code) {
        if (done) return;
        done = true;
        if (code != null) setResult(RESULT_OK, new Intent().putExtra(EXTRA_CODE, code));
        else setResult(RESULT_CANCELED);
        finish();
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        done = true;
        if (executor != null) executor.shutdown();
    }
}
