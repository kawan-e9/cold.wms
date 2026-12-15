package id.cold.wms;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;
import java.util.TimeZone;

/** Basis semua varian App Widget Cold WMS v4.14. Varian terdaftar
 *  terpisah: strip 4x1, mini 2x1, ringkas 2x2, lebar 4x2 truk
 *  berikutnya, besar 4x3 daftar antrean, stok/progres 4x2.
 *  Background bitmap native ala Sailfish: ambience gelap dan samar
 *  mengikuti cuaca/jam secara visual saja, tanpa teks cuaca/suhu/
 *  lokasi/live/cache dan tanpa gambar kendaraan, dengan garis progres
 *  tipis mengikuti rit (0/10 kosong, 5/10 separuh, 10/10 penuh +
 *  상차 완료 · Selesai). Ketuk widget membuka aplikasi ke Dispatch;
 *  tombol refresh menggambar ulang ambience + cuaca bila basi. Tanpa data
 *  tersimpan hanya petunjuk membuka aplikasi, tanpa angka palsu. */
public class ColdWmsWidgetProvider extends AppWidgetProvider {
    @Override
    public void onEnabled(Context context) {
        // Widget pertama dipasang: langsung gambar isi. Receiver wajib
        // exported=true agar broadcast APPWIDGET_UPDATE dari sistem/
        // launcher vivo sampai (perbaikan v4.11). Akar blank putih
        // sebenarnya (v4.13): layout ringkas/lebar/besar/stok memakai
        // elemen <Space>, yang BUKAN view beranotasi @RemoteView,
        // sehingga inflasi RemoteViews gagal di proses launcher dan
        // placeholder putih tampil; kegagalan itu tidak melempar
        // exception ke aplikasi, jadi fallback tidak pernah terpicu.
        // Strip/mini tanpa <Space> tampil normal. Spacer kini
        // LinearLayout kosong; tools/cek.py menolak view non-RemoteViews.
        ColdWmsWidgetStore.updateAll(context);
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] appWidgetIds) {
        for (int id : appWidgetIds) {
            try {
                manager.updateAppWidget(id,
                        buildViews(context, getClass(), manager.getAppWidgetOptions(id)));
            } catch (Exception e) {
                try { manager.updateAppWidget(id, fallbackViews(context)); }
                catch (Exception ignored) {}
            }
        }
        ColdWmsWidgetStore.maybeFetchWeather(context, false);
        ColdWmsWidgetStore.scheduleTick(context);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager,
                                          int appWidgetId, Bundle newOptions) {
        try {
            manager.updateAppWidget(appWidgetId,
                    buildViews(context, getClass(), newOptions));
        } catch (Exception e) {
            try { manager.updateAppWidget(appWidgetId, fallbackViews(context)); }
            catch (Exception ignored) {}
        }
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (intent != null && ColdWmsWidgetStore.ACTION_REFRESH.equals(intent.getAction())) {
            // Refresh/tik: majukan frame ambience (awan/hujan/salju
            // bergeser antar pembaruan), ambil cuaca bila basi,
            // gambar ulang semua varian.
            SharedPreferences prefs = context.getSharedPreferences(
                    ColdWmsWidgetStore.PREFS, Context.MODE_PRIVATE);
            prefs.edit().putLong(ColdWmsWidgetStore.KEY_FRAME,
                    prefs.getLong(ColdWmsWidgetStore.KEY_FRAME, 0L) + 1L).apply();
            ColdWmsWidgetStore.updateAll(context);
            ColdWmsWidgetStore.maybeFetchWeather(context, true);
        }
    }

    static int kindFor(Class<?> providerClass) {
        if (providerClass == ColdWmsWidgetStripProvider.class) return ColdWmsWidgetScene.KIND_STRIP;
        if (providerClass == ColdWmsWidgetMiniProvider.class) return ColdWmsWidgetScene.KIND_MINI;
        if (providerClass == ColdWmsWidgetCompactProvider.class) return ColdWmsWidgetScene.KIND_COMPACT;
        if (providerClass == ColdWmsWidgetWideProvider.class) return ColdWmsWidgetScene.KIND_WIDE;
        if (providerClass == ColdWmsWidgetListProvider.class) return ColdWmsWidgetScene.KIND_LIST;
        return ColdWmsWidgetScene.KIND_STOCK;
    }

    static int layoutFor(Class<?> providerClass) {
        if (providerClass == ColdWmsWidgetStripProvider.class) return R.layout.widget_cold_wms_strip;
        if (providerClass == ColdWmsWidgetMiniProvider.class) return R.layout.widget_cold_wms_mini;
        if (providerClass == ColdWmsWidgetCompactProvider.class) return R.layout.widget_cold_wms_compact;
        if (providerClass == ColdWmsWidgetWideProvider.class) return R.layout.widget_cold_wms_wide;
        if (providerClass == ColdWmsWidgetListProvider.class) return R.layout.widget_cold_wms_list;
        return R.layout.widget_cold_wms;
    }

    /** Batas piksel bitmap background. v4.6 mengirim 800x600 (1,92 MB
     *  ARGB) dan 800x440 (1,41 MB) lewat RemoteViews; transaksi Binder
     *  launcher vivo menolaknya sehingga varian besar "tidak dapat
     *  menambahkan widget". Semua varian kini di bawah 140 ribu piksel
     *  (maks ~560 KB ARGB, jauh di bawah batas Binder ~1 MB). */
    static final int MAX_SCENE_PIXELS = 140000;

    /** Ukuran bitmap mengikuti ukuran widget sebenarnya dari options
     *  (dp), diskalakan hemat dan dibatasi MAX_SCENE_PIXELS. Rasio
     *  bitmap sama dengan rasio widget sehingga fitXY tidak memotong
     *  garis progres dan tidak mendistorsi berarti. */
    static int[] sceneSize(int kind, Bundle options, float density) {
        int wDp, hDp;
        switch (kind) {
            case ColdWmsWidgetScene.KIND_STRIP: wDp = 320; hDp = 56; break;
            case ColdWmsWidgetScene.KIND_MINI: wDp = 160; hDp = 56; break;
            case ColdWmsWidgetScene.KIND_COMPACT: wDp = 170; hDp = 170; break;
            case ColdWmsWidgetScene.KIND_LIST: wDp = 320; hDp = 220; break;
            default: wDp = 320; hDp = 150; break;
        }
        if (options != null) {
            int ow = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0);
            int oh = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0);
            if (ow >= 70) wDp = ow;
            if (oh >= 40) hDp = oh;
        }
        float scale = Math.max(1.0f, Math.min(2.0f, density));
        int w = Math.max(160, Math.round(wDp * scale));
        int h = Math.max(80, Math.round(hDp * scale));
        double pixels = (double) w * h;
        if (pixels > MAX_SCENE_PIXELS) {
            double shrink = Math.sqrt(MAX_SCENE_PIXELS / pixels);
            w = Math.max(160, (int) Math.floor(w * shrink));
            h = Math.max(80, (int) Math.floor(h * shrink));
        }
        return new int[]{w, h};
    }

    static RemoteViews buildViews(Context context, Class<?> providerClass) {
        return buildViews(context, providerClass, null);
    }

    /** Fallback gelap terbaca bila layout/bitmap/data widget gagal:
     *  tidak pernah mengembalikan blank putih ke launcher. */
    static RemoteViews fallbackViews(Context context) {
        RemoteViews views = new RemoteViews(context.getPackageName(),
                R.layout.widget_cold_wms_fallback);
        try {
            Intent open = new Intent(context, MainActivity.class);
            open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            open.putExtra("openTab", "dispatch");
            PendingIntent pending = PendingIntent.getActivity(
                    context, 4111, open,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            views.setOnClickPendingIntent(R.id.widget_fallback_root, pending);
            views.setTextViewText(R.id.widget_fallback_title, "Cold WMS");
            views.setTextViewText(R.id.widget_fallback_body,
                    "Ketuk untuk membuka aplikasi dan memuat sisa truk.");
        } catch (Exception ignored) {}
        return views;
    }

    static RemoteViews buildViews(Context context, Class<?> providerClass, Bundle options) {
        try {
            return buildViewsInternal(context, providerClass, options);
        } catch (Exception e) {
            return fallbackViews(context);
        }
    }

    private static RemoteViews buildViewsInternal(Context context, Class<?> providerClass, Bundle options) {
        int kind = kindFor(providerClass);
        RemoteViews views = new RemoteViews(context.getPackageName(), layoutFor(providerClass));
        SharedPreferences prefs = context.getSharedPreferences(
                ColdWmsWidgetStore.PREFS, Context.MODE_PRIVATE);
        boolean hasData = prefs.getBoolean(ColdWmsWidgetStore.KEY_HAS_DATA, false);
        int selesai = prefs.getInt(ColdWmsWidgetStore.KEY_RIT_SELESAI, 0);
        int total = prefs.getInt(ColdWmsWidgetStore.KEY_RIT_TOTAL, 0);
        boolean done = hasData && ColdWmsWidgetScene.isDone(selesai, total);

        // Ambience cuaca Sailfish + garis progres sebagai background full.
        try {
            ColdWmsWidgetScene.Data d = new ColdWmsWidgetScene.Data();
            d.hasData = hasData;
            d.ritSelesai = selesai;
            d.ritTotal = total;
            d.kind = kind;
            d.weatherCode = prefs.getInt(ColdWmsWidgetStore.KEY_WX_CODE, -1);
            d.isDay = prefs.getInt(ColdWmsWidgetStore.KEY_WX_IS_DAY, -1);
            d.cloudCover = prefs.getInt(ColdWmsWidgetStore.KEY_WX_CLOUD, 0);
            d.precip = prefs.getFloat(ColdWmsWidgetStore.KEY_WX_PRECIP, 0f);
            d.wind = prefs.getFloat(ColdWmsWidgetStore.KEY_WX_WIND, 0f);
            d.sunriseMin = prefs.getInt(ColdWmsWidgetStore.KEY_WX_SUNRISE, 456);
            d.sunsetMin = prefs.getInt(ColdWmsWidgetStore.KEY_WX_SUNSET, 1038);
            Calendar now = Calendar.getInstance(TimeZone.getTimeZone("Asia/Seoul"));
            d.nowMin = now.get(Calendar.HOUR_OF_DAY) * 60 + now.get(Calendar.MINUTE);
            // Frame dari menit berjalan + ketukan refresh: gerakan kecil
            // antar pembaruan tanpa animasi terus-menerus.
            d.frame = System.currentTimeMillis() / 60000L
                    + prefs.getLong(ColdWmsWidgetStore.KEY_FRAME, 0L);
            int[] size = sceneSize(kind, options,
                    context.getResources().getDisplayMetrics().density);
            views.setImageViewBitmap(R.id.widget_scene,
                    ColdWmsWidgetScene.render(size[0], size[1], d));
        } catch (Exception ignored) {}

        // Ketuk widget/background membuka aplikasi ke Dispatch.
        Intent open = new Intent(context, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        open.putExtra("openTab", "dispatch");
        PendingIntent pending = PendingIntent.getActivity(
                context, providerClass.hashCode(), open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        views.setOnClickPendingIntent(R.id.widget_root, pending);
        try { views.setOnClickPendingIntent(R.id.widget_scene, pending); }
        catch (Exception ignored) {}

        // Tombol refresh: gambar ulang ambience + cuaca bila basi.
        Intent refresh = new Intent(context, providerClass);
        refresh.setAction(ColdWmsWidgetStore.ACTION_REFRESH);
        PendingIntent refreshPending = PendingIntent.getBroadcast(
                context, providerClass.hashCode() + 77, refresh,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        try { views.setOnClickPendingIntent(R.id.widget_refresh, refreshPending); }
        catch (Exception ignored) {}

        setVisibility(views, R.id.widget_done, done ? View.VISIBLE : View.GONE);
        if (done) {
            // 2x2: baris selesai menggantikan baris rit agar isi tidak
            // bertambah tinggi dan kepotong; rit tetap terbaca di sini.
            setText(views, R.id.widget_done, kind == ColdWmsWidgetScene.KIND_COMPACT
                    ? "상차 완료 · " + selesai + "/" + total
                    : "상차 완료 · Selesai " + selesai + "/" + total);
            if (kind == ColdWmsWidgetScene.KIND_COMPACT) {
                setVisibility(views, R.id.widget_progress_text, View.GONE);
            }
        }

        if (!hasData) {
            setVisibility(views, R.id.widget_data, View.GONE);
            setVisibility(views, R.id.widget_empty, View.VISIBLE);
            setText(views, R.id.widget_updated, "Belum ada data");
            return views;
        }

        int sisa = prefs.getInt(ColdWmsWidgetStore.KEY_SISA_FISIK, 0);
        int antrean = prefs.getInt(ColdWmsWidgetStore.KEY_ANTREAN, 0);
        String tanggal = prefs.getString(ColdWmsWidgetStore.KEY_TANGGAL, "");
        String diperbarui = prefs.getString(ColdWmsWidgetStore.KEY_DIPERBARUI, "");
        String nextCenter = prefs.getString(ColdWmsWidgetStore.KEY_NEXT_CENTER, "");
        String nextPlate = prefs.getString(ColdWmsWidgetStore.KEY_NEXT_PLATE, "");
        String nextDriver = prefs.getString(ColdWmsWidgetStore.KEY_NEXT_DRIVER, "");
        String nextEta = prefs.getString(ColdWmsWidgetStore.KEY_NEXT_ETA, "");
        String nextDetail = prefs.getString(ColdWmsWidgetStore.KEY_NEXT_DETAIL, "");
        int persen = total > 0 ? Math.round((selesai * 100f) / total) : 0;
        boolean emptyQueue = antrean <= 0;

        setVisibility(views, R.id.widget_data, View.VISIBLE);
        setVisibility(views, R.id.widget_empty, View.GONE);

        setText(views, R.id.widget_stock, sisa + " P");
        setText(views, R.id.widget_remaining, antrean + " truk");
        setText(views, R.id.widget_queue, emptyQueue
                ? "Antrean selesai" : "Sisa " + antrean + " truk/rit");
        setText(views, R.id.widget_progress_text,
                kind == ColdWmsWidgetScene.KIND_COMPACT
                        ? "Rit " + selesai + "/" + total + " · " + persen + "%"
                        : "Rit " + selesai + "/" + total + " (" + persen + "%)");
        try { views.setProgressBar(R.id.widget_progress, 100, persen, false); }
        catch (Exception ignored) {}

        if (emptyQueue) {
            setText(views, R.id.widget_next_center, "Tidak ada truk menunggu");
            setText(views, R.id.widget_next_eta, kind == ColdWmsWidgetScene.KIND_COMPACT
                    ? (done ? "Antrean selesai" : "Selesai hari ini")
                    : (done ? "상차 완료 · antrean selesai"
                            : "Antrean hari ini selesai"));
            setText(views, R.id.widget_next_detail, "Rit " + selesai + "/" + total + " selesai");
        } else {
            setText(views, R.id.widget_next_center,
                    nextCenter == null || nextCenter.isEmpty() ? "Truk berikutnya" : nextCenter);
            setText(views, R.id.widget_next_eta,
                    kind == ColdWmsWidgetScene.KIND_COMPACT
                            ? compactEtaLabel(nextEta)
                            : (nextEta == null || nextEta.isEmpty()
                                    ? "Estimasi belum ada" : nextEta));
            String detail = nextDetail == null ? "" : nextDetail;
            if (detail.isEmpty()) {
                StringBuilder sb = new StringBuilder();
                if (nextPlate != null && !nextPlate.isEmpty()) sb.append(nextPlate);
                if (nextDriver != null && !nextDriver.isEmpty()) {
                    if (sb.length() > 0) sb.append(" · ");
                    sb.append(nextDriver);
                }
                detail = sb.toString();
            }
            setText(views, R.id.widget_next_detail, detail);
        }

        int[] rowIds = new int[]{R.id.widget_row_1, R.id.widget_row_2,
                R.id.widget_row_3, R.id.widget_row_4};
        JSONArray queue = null;
        try { queue = new JSONArray(prefs.getString(ColdWmsWidgetStore.KEY_QUEUE_JSON, "[]")); }
        catch (Exception ignored) {}
        for (int i = 0; i < rowIds.length; i++) {
            String line = "";
            if (queue != null && i < queue.length()) {
                JSONObject item = queue.optJSONObject(i);
                if (item != null) {
                    String time = item.optString("timeLabel", "");
                    String center = item.optString("center", "");
                    String plate = item.optString("plate", "");
                    String driver = item.optString("driver", "");
                    int pallets = item.optInt("pallets", 0);
                    StringBuilder sb = new StringBuilder();
                    sb.append(i + 1).append(". ");
                    if (!time.isEmpty()) sb.append(time).append(" · ");
                    sb.append(center);
                    if (!plate.isEmpty()) sb.append(" · ").append(plate);
                    if (!driver.isEmpty()) sb.append(" · ").append(driver);
                    if (pallets > 0) sb.append(" · ").append(pallets).append("P");
                    line = sb.toString();
                }
            }
            if (i == 0 && line.isEmpty() && emptyQueue) line = "Tidak ada truk menunggu";
            setText(views, rowIds[i], line);
            setVisibility(views, rowIds[i], line.isEmpty() ? View.GONE : View.VISIBLE);
        }

        String stamp = tanggal == null ? "" : tanggal;
        if (diperbarui != null && !diperbarui.isEmpty()) {
            stamp = stamp.isEmpty() ? diperbarui : stamp + " · " + diperbarui;
        }
        setText(views, R.id.widget_updated,
                stamp.isEmpty() ? "Diperbarui dari aplikasi" : "Diperbarui " + stamp);
        return views;
    }


    /** Estimasi khusus 2x2: jam + sisa waktu ringkas satu baris utuh,
     *  tanpa kata "Estimasi" yang membuat ellipsis di screenshot Wahyu.
     *  Contoh: "±15:00 · 38m", "±15:00 · 1j38m",
     *  "15:00 · +38m" (sudah lewat), "Belum estimasi". */
    static String compactEtaLabel(String eta) {
        if (eta == null || eta.trim().isEmpty()
                || eta.startsWith("Estimasi belum ada")) {
            return "Belum estimasi";
        }
        String out = eta.trim();
        if (out.startsWith("Estimasi ")) out = out.substring("Estimasi ".length());
        if (out.startsWith("Jadwal ")) out = out.substring("Jadwal ".length());
        out = out.replace("j ", "j");
        if (out.endsWith(" lagi")) out = out.substring(0, out.length() - 5);
        out = out.replace(" · lewat ", " · +");
        return out;
    }

    private static void setText(RemoteViews views, int id, String text) {
        try { views.setTextViewText(id, text == null ? "" : text); }
        catch (Exception ignored) {}
    }

    private static void setVisibility(RemoteViews views, int id, int visibility) {
        try { views.setViewVisibility(id, visibility); }
        catch (Exception ignored) {}
    }
}
