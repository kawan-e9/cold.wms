package id.cold.wms;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;
import java.util.TimeZone;

/** Basis semua varian App Widget Cold WMS v4.6. Varian terdaftar
 *  terpisah: strip 4x1, mini 2x1, ringkas 2x2, lebar 4x2 truk
 *  berikutnya, besar 4x3 daftar antrean, stok/progres 4x2.
 *  Background full adegan bitmap native: langit cuaca Eumseong +
 *  forklift memuat palet ke truk, posisi forklift mengikuti progres
 *  rit (0/10 jauh, 5/10 tengah, 10/10 berdekatan + 상차 완료).
 *  Ketuk widget/adegan membuka aplikasi ke Dispatch; tombol refresh
 *  menggambar ulang adegan + mengambil cuaca bila basi. Tanpa data
 *  tersimpan hanya petunjuk membuka aplikasi, tanpa angka palsu. */
public class ColdWmsWidgetProvider extends AppWidgetProvider {
    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] appWidgetIds) {
        for (int id : appWidgetIds) {
            manager.updateAppWidget(id, buildViews(context, getClass()));
        }
        ColdWmsWidgetStore.maybeFetchWeather(context, false);
        ColdWmsWidgetStore.scheduleTick(context);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (intent != null && ColdWmsWidgetStore.ACTION_REFRESH.equals(intent.getAction())) {
            // Refresh/tik: majukan frame adegan (awan, hujan, garpu,
            // beacon bergerak antar pembaruan), ambil cuaca bila basi,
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

    private static int[] sceneSize(int kind) {
        switch (kind) {
            case ColdWmsWidgetScene.KIND_STRIP: return new int[]{880, 220};
            case ColdWmsWidgetScene.KIND_MINI: return new int[]{440, 220};
            case ColdWmsWidgetScene.KIND_COMPACT: return new int[]{460, 460};
            case ColdWmsWidgetScene.KIND_LIST: return new int[]{800, 600};
            default: return new int[]{800, 440};
        }
    }

    static RemoteViews buildViews(Context context, Class<?> providerClass) {
        int kind = kindFor(providerClass);
        RemoteViews views = new RemoteViews(context.getPackageName(), layoutFor(providerClass));
        SharedPreferences prefs = context.getSharedPreferences(
                ColdWmsWidgetStore.PREFS, Context.MODE_PRIVATE);
        boolean hasData = prefs.getBoolean(ColdWmsWidgetStore.KEY_HAS_DATA, false);
        int selesai = prefs.getInt(ColdWmsWidgetStore.KEY_RIT_SELESAI, 0);
        int total = prefs.getInt(ColdWmsWidgetStore.KEY_RIT_TOTAL, 0);
        boolean done = hasData && ColdWmsWidgetScene.isDone(selesai, total);

        // Adegan cuaca + forklift-truk sebagai background full.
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
            int[] size = sceneSize(kind);
            views.setImageViewBitmap(R.id.widget_scene,
                    ColdWmsWidgetScene.render(size[0], size[1], d));
        } catch (Exception ignored) {}

        // Ketuk widget/adegan membuka aplikasi ke Dispatch.
        Intent open = new Intent(context, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        open.putExtra("openTab", "dispatch");
        PendingIntent pending = PendingIntent.getActivity(
                context, providerClass.hashCode(), open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        views.setOnClickPendingIntent(R.id.widget_root, pending);
        try { views.setOnClickPendingIntent(R.id.widget_scene, pending); }
        catch (Exception ignored) {}

        // Tombol refresh: gambar ulang adegan + cuaca bila basi.
        Intent refresh = new Intent(context, providerClass);
        refresh.setAction(ColdWmsWidgetStore.ACTION_REFRESH);
        PendingIntent refreshPending = PendingIntent.getBroadcast(
                context, providerClass.hashCode() + 77, refresh,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        try { views.setOnClickPendingIntent(R.id.widget_refresh, refreshPending); }
        catch (Exception ignored) {}

        setText(views, R.id.widget_weather, weatherLabel(prefs));
        setVisibility(views, R.id.widget_done, done ? View.VISIBLE : View.GONE);
        if (done) setText(views, R.id.widget_done, "상차 완료 · Selesai " + selesai + "/" + total);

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
                "Rit " + selesai + "/" + total + " (" + persen + "%)");
        try { views.setProgressBar(R.id.widget_progress, 100, persen, false); }
        catch (Exception ignored) {}

        if (emptyQueue) {
            setText(views, R.id.widget_next_center, "Tidak ada truk menunggu");
            setText(views, R.id.widget_next_eta, done
                    ? "상차 완료 · antrean selesai" : "Antrean hari ini selesai");
            setText(views, R.id.widget_next_detail, "Rit " + selesai + "/" + total + " selesai");
        } else {
            setText(views, R.id.widget_next_center,
                    nextCenter == null || nextCenter.isEmpty() ? "Truk berikutnya" : nextCenter);
            setText(views, R.id.widget_next_eta,
                    nextEta == null || nextEta.isEmpty() ? "Estimasi belum ada" : nextEta);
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

    /** Label cuaca jujur: live/cache + jam ambil, atau belum terambil. */
    static String weatherLabel(SharedPreferences prefs) {
        int code = prefs.getInt(ColdWmsWidgetStore.KEY_WX_CODE, -1);
        long at = prefs.getLong(ColdWmsWidgetStore.KEY_WX_AT, 0L);
        if (code < 0 || at <= 0) return "Cuaca Eumseong · belum terambil · ketuk tombol refresh";
        Calendar cal = Calendar.getInstance(TimeZone.getTimeZone("Asia/Seoul"));
        cal.setTimeInMillis(at);
        String hhmm = String.format("%02d:%02d",
                cal.get(Calendar.HOUR_OF_DAY), cal.get(Calendar.MINUTE));
        boolean live = prefs.getBoolean(ColdWmsWidgetStore.KEY_WX_LIVE, false)
                && System.currentTimeMillis() - at < 15 * 60 * 1000L;
        return "Eumseong · " + ColdWmsWidgetScene.conditionLabel(code)
                + (live ? " · live " : " · cache ") + hhmm;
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
