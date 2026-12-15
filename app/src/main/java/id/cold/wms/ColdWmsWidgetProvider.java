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

/** Basis semua varian App Widget Cold WMS. Varian terdaftar terpisah:
 *  ringkas sisa truk, lebar truk berikutnya + estimasi, besar daftar
 *  antrean, dan stok/progres. Ketuk widget membuka aplikasi. Tanpa
 *  data tersimpan hanya petunjuk membuka aplikasi, tanpa angka palsu. */
public class ColdWmsWidgetProvider extends AppWidgetProvider {
    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] appWidgetIds) {
        for (int id : appWidgetIds) {
            manager.updateAppWidget(id, buildViews(context, getClass()));
        }
    }

    static int layoutFor(Class<?> providerClass) {
        if (providerClass == ColdWmsWidgetCompactProvider.class) return R.layout.widget_cold_wms_compact;
        if (providerClass == ColdWmsWidgetWideProvider.class) return R.layout.widget_cold_wms_wide;
        if (providerClass == ColdWmsWidgetListProvider.class) return R.layout.widget_cold_wms_list;
        return R.layout.widget_cold_wms;
    }

    static RemoteViews buildViews(Context context, Class<?> providerClass) {
        RemoteViews views = new RemoteViews(context.getPackageName(), layoutFor(providerClass));
        SharedPreferences prefs = context.getSharedPreferences(
                ColdWmsWidgetStore.PREFS, Context.MODE_PRIVATE);
        boolean hasData = prefs.getBoolean(ColdWmsWidgetStore.KEY_HAS_DATA, false);

        Intent open = new Intent(context, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pending = PendingIntent.getActivity(
                context, providerClass.hashCode(), open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        views.setOnClickPendingIntent(R.id.widget_root, pending);

        if (!hasData) {
            setVisibility(views, R.id.widget_data, View.GONE);
            setVisibility(views, R.id.widget_empty, View.VISIBLE);
            setText(views, R.id.widget_updated, "Belum ada data");
            return views;
        }

        int sisa = prefs.getInt(ColdWmsWidgetStore.KEY_SISA_FISIK, 0);
        int antrean = prefs.getInt(ColdWmsWidgetStore.KEY_ANTREAN, 0);
        int selesai = prefs.getInt(ColdWmsWidgetStore.KEY_RIT_SELESAI, 0);
        int total = prefs.getInt(ColdWmsWidgetStore.KEY_RIT_TOTAL, 0);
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
            setText(views, R.id.widget_next_eta, "Antrean hari ini selesai");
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

        // Daftar antrean besar: maksimal 4 baris tetap RemoteViews.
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

    private static void setText(RemoteViews views, int id, String text) {
        try { views.setTextViewText(id, text == null ? "" : text); }
        catch (Exception ignored) {}
    }

    private static void setVisibility(RemoteViews views, int id, int visibility) {
        try { views.setViewVisibility(id, visibility); }
        catch (Exception ignored) {}
    }
}
