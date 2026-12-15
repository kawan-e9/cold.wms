package id.cold.wms;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

/** Penyimpanan ringkasan Cold WMS untuk semua varian App Widget.
 *  Isi utama: sisa truk/rit, truk berikutnya + estimasi jam datang
 *  dari jadwal antrean, daftar antrean, stok dan progres. Bukan
 *  seluruh state aplikasi; nomor HP supir tidak ikut disimpan. */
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

    private ColdWmsWidgetStore() {}

    public static void saveJsonAndUpdate(Context context, String json) {
        try {
            JSONObject o = new JSONObject(json == null ? "{}" : json);
            SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            JSONArray queue = o.optJSONArray("queue");
            prefs.edit()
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
                    .putString(KEY_QUEUE_JSON, queue == null ? "[]" : queue.toString())
                    .apply();
        } catch (Exception ignored) {
            return;
        }
        updateAll(context);
    }

    /** Kompatibilitas payload lama v4.5 awal. */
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
        Class<?>[] providers = new Class<?>[]{
                ColdWmsWidgetCompactProvider.class,
                ColdWmsWidgetWideProvider.class,
                ColdWmsWidgetListProvider.class,
                ColdWmsWidgetProvider.class
        };
        for (Class<?> providerClass : providers) {
            ComponentName provider = new ComponentName(context, providerClass);
            int[] ids = manager.getAppWidgetIds(provider);
            for (int id : ids) {
                manager.updateAppWidget(id,
                        ColdWmsWidgetProvider.buildViews(context, providerClass));
            }
        }
    }
}
