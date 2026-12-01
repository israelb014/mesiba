package com.ibfix.mesiba;

import android.content.Context;
import androidx.annotation.NonNull;
import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.ExistingWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.OneTimeWorkRequest;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import java.util.concurrent.TimeUnit;

/** סנכרון ברקע כל 3 שעות, רק כשיש רשת. כישלון שקט; הפעם הבאה תנסה שוב. */
public class BandWorker extends Worker {

    private static final String PERIODIC = "mesiba_band_periodic";
    private static final String ONCE = "mesiba_band_once";

    public BandWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    private static Constraints online() {
        return new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build();
    }

    /** מוודא שהעבודה המחזורית מתוזמנת (לא מחליף אחת קיימת). */
    static void ensure(Context ctx) {
        try {
            PeriodicWorkRequest req = new PeriodicWorkRequest.Builder(BandWorker.class, 3, TimeUnit.HOURS).setConstraints(online()).build();
            WorkManager.getInstance(ctx.getApplicationContext()).enqueueUniquePeriodicWork(PERIODIC, ExistingPeriodicWorkPolicy.KEEP, req);
        } catch (Exception ignored) {
            /* בלי WorkManager נשאר הסנכרון בפתיחת האפליקציה */
        }
    }

    static void syncSoon(Context ctx) {
        try {
            OneTimeWorkRequest req = new OneTimeWorkRequest.Builder(BandWorker.class).setConstraints(online()).build();
            WorkManager.getInstance(ctx.getApplicationContext()).enqueueUniqueWork(ONCE, ExistingWorkPolicy.REPLACE, req);
        } catch (Exception ignored) {
            /* כנ"ל */
        }
    }

    static void cancel(Context ctx) {
        try {
            WorkManager wm = WorkManager.getInstance(ctx.getApplicationContext());
            wm.cancelUniqueWork(PERIODIC);
            wm.cancelUniqueWork(ONCE);
        } catch (Exception ignored) {
            /* אין מה לבטל */
        }
    }

    @NonNull
    @Override
    public Result doWork() {
        Context ctx = getApplicationContext();
        try {
            BandSync.Result r = BandSync.run(ctx);
            if (BandSync.OK.equals(r.result)) BandStore.addPending(ctx, r.bodies);
            if (BandSync.OK.equals(r.result) || BandSync.UNAUTHORIZED.equals(r.result)) MesibaPlugin.emitBandChanged();
        } catch (Exception ignored) {
            /* שקט */
        }
        return Result.success();
    }
}
