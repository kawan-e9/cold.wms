package id.cold.wms;

import android.Manifest;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.SystemClock;

import org.json.JSONArray;
import org.json.JSONObject;


/** Penyimpanan ringkasan Cold WMS untuk semua varian App Widget v4.17.
 *  Isi utama: sisa truk/rit, truk berikutnya + estimasi jam datang dari
 *  jadwal antrean, daftar antrean, stok, dan progres rit. Background
 *  widget tekstur kartu aplikasi dalam yang statis, jadi tidak ada data
 *  latar dinamis yang disimpan atau diambil. Bukan seluruh state
 *  aplikasi; nomor HP supir tidak ikut disimpan. */
public final class ColdWmsWidgetStore {
    public static final String PREFS = "cold_wms_widget";
    public static final String KEY_HAS_DATA = "has_data";
    public static final String KEY_SISA_FISIK = "sisa_fisik";
    public static final String KEY_ANTREAN = "antrean_rit";
    public static final String KEY_RIT_SELESAI = "rit_selesai";
    public static final String KEY_RIT_TOTAL = "rit_total";
    public static final String KEY_TANGGAL = "tanggal";
    public static final String KEY_DIPERBARUI = "diperbarui";
    public static final String KEY_NEXT_CENTER = "next_center";
    public static final String KEY_NEXT_PLATE = "next_plate";
    public static final String KEY_NEXT_DRIVER = "next_driver";
    public static final String KEY_NEXT_ETA = "next_eta_label";
    public static final String KEY_NEXT_DETAIL = "next_detail";
    public static final String KEY_QUEUE_JSON = "queue_json";

    public static final String ACTION_REFRESH = "id.cold.wms.WIDGET_REFRESH";

    /** v4.22 notifikasi native status truk (POST_NOTIFICATIONS). */
    private static final String NOTIF_CHANNEL = "truk_status";
    private static final int NOTIF_ID = 4602;
    private static final String KEY_NOTIF_SIG = "notif_sig";

    private ColdWmsWidgetStore() {}

    public static Class<?>[] providers() {
        return new Class<?>[]{
                ColdWmsWidgetStripProvider.class,
                ColdWmsWidgetMiniProvider.class,
                ColdWmsWidgetCompactProvider.class,
                ColdWmsWidgetTallProvider.class,
                ColdWmsWidgetWideProvider.class,
                ColdWmsWidgetListProvider.class,
                ColdWmsWidgetProvider.class
        };
    }

    public static void saveJsonAndUpdate(Context context, String json) {
        try {
            JSONObject o = new JSONObject(json == null ? "{}" : json);
            SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            JSONArray queue = o.optJSONArray("queue");
            SharedPreferences.Editor ed = prefs.edit()
                    .putBoolean(KEY_HAS_DATA, true)
                    .putInt(KEY_SISA_FISIK, o.optInt("sisaFisik", 0))
                    .putInt(KEY_ANTREAN, Math.max(0, o.optInt("sisaTruk", 0)))
                    .putInt(KEY_RIT_SELESAI, Math.max(0, o.optInt("ritSelesai", 0)))
                    .putInt(KEY_RIT_TOTAL, Math.max(0, o.optInt("ritTotal", 0)))
                    .putString(KEY_TANGGAL, o.optString("tanggal", ""))
                    .putString(KEY_DIPERBARUI, o.optString("diperbarui", ""))
                    .putString(KEY_NEXT_CENTER, o.optString("nextCenter", ""))
                    .putString(KEY_NEXT_PLATE, o.optString("nextPlate", ""))
                    .putString(KEY_NEXT_DRIVER, o.optString("nextDriver", ""))
                    .putString(KEY_NEXT_ETA, o.optString("nextEtaLabel", ""))
                    .putString(KEY_NEXT_DETAIL, o.optString("nextDetail", ""))
                    .putString(KEY_QUEUE_JSON, queue == null ? "[]" : queue.toString());
            ed.apply();
        } catch (Exception ignored) {
            return;
        }
        maybeNotifyTruckStatus(context);
        updateAll(context);
    }

    /** Kompatibilitas payload lama. */
    public static void saveAndUpdate(Context context, int sisaFisik, int antreanRit,
                                     int ritSelesai, int ritTotal,
                                     String tanggal, String diperbarui) {
        try {
            JSONObject o = new JSONObject();
            o.put("sisaFisik", sisaFisik);
            o.put("sisaTruk", antreanRit);
            o.put("ritSelesai", ritSelesai);
            o.put("ritTotal", ritTotal);
            o.put("tanggal", tanggal == null ? "" : tanggal);
            o.put("diperbarui", diperbarui == null ? "" : diperbarui);
            o.put("queue", new JSONArray());
            saveJsonAndUpdate(context, o.toString());
        } catch (Exception ignored) {}
    }

    public static void updateAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        for (Class<?> providerClass : providers()) {
            ComponentName provider = new ComponentName(context, providerClass);
            int[] ids = manager.getAppWidgetIds(provider);
            for (int id : ids) {
                try {
                    manager.updateAppWidget(id, ColdWmsWidgetProvider.buildViews(
                            context, providerClass, manager.getAppWidgetOptions(id)));
                } catch (Exception e) {
                    try {
                        manager.updateAppWidget(id,
                                ColdWmsWidgetProvider.fallbackViews(context));
                    } catch (Exception ignored) {}
                }
            }
        }
        scheduleTick(context);
    }

    /** Notifikasi status sisa truk v4.22: satu notifikasi tenang
     *  (IMPORTANCE_LOW, tanpa bunyi/getar) yang diperbarui hanya bila
     *  sisa truk/jurusan/ETA berubah, dan hilang sendiri saat antrean
     *  selesai. Ketuk membuka aplikasi ke Dispatch. Tanpa izin
     *  POST_NOTIFICATIONS di Android 13+ notifikasi dilewati diam-diam;
     *  panduan izin di MainActivity yang memintanya. */
    public static void maybeNotifyTruckStatus(Context context) {
        try {
            NotificationManager nm = (NotificationManager)
                    context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            SharedPreferences prefs =
                    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            int sisa = prefs.getInt(KEY_ANTREAN, 0);
            if (!prefs.getBoolean(KEY_HAS_DATA, false) || sisa <= 0) {
                nm.cancel(NOTIF_ID);
                prefs.edit().remove(KEY_NOTIF_SIG).apply();
                return;
            }
            if (Build.VERSION.SDK_INT >= 33
                    && context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                            != PackageManager.PERMISSION_GRANTED) {
                return;
            }
            String center = prefs.getString(KEY_NEXT_CENTER, "");
            String eta = prefs.getString(KEY_NEXT_ETA, "");
            String sig = sisa + "|" + center + "|" + eta;
            if (sig.equals(prefs.getString(KEY_NOTIF_SIG, ""))) return;
            if (Build.VERSION.SDK_INT >= 26
                    && nm.getNotificationChannel(NOTIF_CHANNEL) == null) {
                NotificationChannel ch = new NotificationChannel(NOTIF_CHANNEL,
                        "Status sisa truk", NotificationManager.IMPORTANCE_LOW);
                ch.setDescription("Sisa truk dan estimasi truk berikutnya");
                ch.setShowBadge(false);
                nm.createNotificationChannel(ch);
            }
            StringBuilder body = new StringBuilder();
            body.append("Sisa ").append(sisa).append(" truk");
            if (center != null && !center.isEmpty()) {
                body.append(" \u00b7 berikutnya ").append(center);
            }
            if (eta != null && !eta.isEmpty()) {
                body.append(" \u00b7 ").append(eta);
            }
            Intent open = new Intent(context, MainActivity.class);
            open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK
                    | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            open.putExtra("openTab", "dispatch");
            PendingIntent pi = PendingIntent.getActivity(context, 4603, open,
                    PendingIntent.FLAG_UPDATE_CURRENT
                            | PendingIntent.FLAG_IMMUTABLE);
            Notification.Builder nb = Build.VERSION.SDK_INT >= 26
                    ? new Notification.Builder(context, NOTIF_CHANNEL)
                    : new Notification.Builder(context);
            nb.setSmallIcon(R.drawable.ic_launcher)
                    .setContentTitle("Cold WMS \u2014 sisa truk")
                    .setContentText(body.toString())
                    .setStyle(new Notification.BigTextStyle()
                            .bigText(body.toString()))
                    .setContentIntent(pi)
                    .setOnlyAlertOnce(true)
                    .setAutoCancel(false)
                    .setOngoing(false);
            nm.notify(NOTIF_ID, nb.build());
            prefs.edit().putString(KEY_NOTIF_SIG, sig).apply();
        } catch (Exception ignored) {}
    }

    /** Tik berkala hemat 15 menit (tidak eksak, dibatch Android) agar
     *  estimasi dan garis progres segar tanpa membuka aplikasi.
     *  Background kartunya statis. */
    public static void scheduleTick(Context context) {
        try {
            AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            Intent intent = new Intent(context, ColdWmsWidgetStripProvider.class);
            intent.setAction(ACTION_REFRESH);
            PendingIntent pi = PendingIntent.getBroadcast(context, 4601, intent,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            am.setInexactRepeating(AlarmManager.ELAPSED_REALTIME,
                    SystemClock.elapsedRealtime() + 15 * 60 * 1000L,
                    15 * 60 * 1000L, pi);
        } catch (Exception ignored) {}
    }

}
