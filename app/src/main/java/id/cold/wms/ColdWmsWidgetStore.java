package id.cold.wms;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.SystemClock;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/** Penyimpanan ringkasan Cold WMS untuk semua varian App Widget v4.11.
 *  Isi utama: sisa truk/rit, truk berikutnya + estimasi jam datang dari
 *  jadwal antrean, daftar antrean, stok, progres rit, dan data cuaca
 *  untuk background ambience Sailfish visual saja (tanpa teks cuaca). Cuaca datang dari
 *  aplikasi (sky.js, Open-Meteo) lewat payload, atau diambil native
 *  secara hemat bila basi (>10 menit) saat widget diperbarui/diketuk
 *  refresh. Bukan seluruh state aplikasi; nomor HP supir tidak ikut
 *  disimpan. */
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
    public static final String KEY_WX_CODE = "wx_code";
    public static final String KEY_WX_IS_DAY = "wx_is_day";
    public static final String KEY_WX_CLOUD = "wx_cloud";
    public static final String KEY_WX_PRECIP = "wx_precip";
    public static final String KEY_WX_WIND = "wx_wind";
    public static final String KEY_WX_SUNRISE = "wx_sunrise_min";
    public static final String KEY_WX_SUNSET = "wx_sunset_min";
    public static final String KEY_WX_AT = "wx_at";
    public static final String KEY_FRAME = "scene_frame";

    public static final String ACTION_REFRESH = "id.cold.wms.WIDGET_REFRESH";
    private static final long WX_STALE_MS = 600000L;
    private static final long WX_FORCE_MIN_MS = 30000L;
    private static final String WX_URL =
            "https://api.open-meteo.com/v1/forecast?latitude=36.94&longitude=127.69"
            + "&current=weather_code,is_day,cloud_cover,precipitation,rain,snowfall,"
            + "wind_speed_10m,wind_direction_10m"
            + "&daily=sunrise,sunset&timezone=Asia%2FSeoul&forecast_days=1";

    private ColdWmsWidgetStore() {}

    public static Class<?>[] providers() {
        return new Class<?>[]{
                ColdWmsWidgetStripProvider.class,
                ColdWmsWidgetMiniProvider.class,
                ColdWmsWidgetCompactProvider.class,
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
            JSONObject wx = o.optJSONObject("weather");
            if (wx != null && wx.has("code")) {
                long at = wx.optLong("at", 0L);
                long prevAt = prefs.getLong(KEY_WX_AT, 0L);
                if (at >= prevAt) {
                    ed.putInt(KEY_WX_CODE, wx.optInt("code", -1))
                      .putInt(KEY_WX_IS_DAY, wx.optInt("isDay", -1))
                      .putInt(KEY_WX_CLOUD, wx.optInt("cloud", 0))
                      .putFloat(KEY_WX_PRECIP, (float) wx.optDouble("precip", 0))
                      .putFloat(KEY_WX_WIND, (float) wx.optDouble("wind", 0))
                      .putInt(KEY_WX_SUNRISE, wx.optInt("sunriseMin", 456))
                      .putInt(KEY_WX_SUNSET, wx.optInt("sunsetMin", 1038))
                      .putLong(KEY_WX_AT, at);
                }
            }
            ed.apply();
        } catch (Exception ignored) {
            return;
        }
        updateAll(context);
        maybeFetchWeather(context, false);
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

    /** Tik berkala hemat 15 menit (tidak eksak, dibatch Android) agar
     *  ambience cuaca/garis progres dan estimasi segar tanpa membuka
     *  aplikasi. Bukan animasi terus-menerus. */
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

    /** Ambil cuaca Open-Meteo native di latar bila basi. Hemat: paling
     *  sering 10 menit sekali; refresh manual minimal jeda 30 detik. */
    public static void maybeFetchWeather(final Context context, boolean force) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        long at = prefs.getLong(KEY_WX_AT, 0L);
        long age = System.currentTimeMillis() - at;
        if (at > 0 && age < (force ? WX_FORCE_MIN_MS : WX_STALE_MS)) return;
        final Context app = context.getApplicationContext();
        new Thread(new Runnable() {
            @Override public void run() {
                HttpURLConnection conn = null;
                try {
                    conn = (HttpURLConnection) new URL(WX_URL).openConnection();
                    conn.setConnectTimeout(6000);
                    conn.setReadTimeout(8000);
                    conn.setRequestProperty("User-Agent", "ColdWmsWidget/4.11");
                    if (conn.getResponseCode() != 200) return;
                    StringBuilder sb = new StringBuilder();
                    BufferedReader br = new BufferedReader(new InputStreamReader(
                            conn.getInputStream(), StandardCharsets.UTF_8));
                    String line;
                    while ((line = br.readLine()) != null) sb.append(line);
                    br.close();
                    JSONObject root = new JSONObject(sb.toString());
                    JSONObject cur = root.getJSONObject("current");
                    JSONObject daily = root.optJSONObject("daily");
                    int sunrise = 456, sunset = 1038;
                    if (daily != null) {
                        sunrise = minutesOf(daily.optJSONArray("sunrise"), sunrise);
                        sunset = minutesOf(daily.optJSONArray("sunset"), sunset);
                    }
                    app.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
                            .putInt(KEY_WX_CODE, cur.optInt("weather_code", -1))
                            .putInt(KEY_WX_IS_DAY, cur.optInt("is_day", -1))
                            .putInt(KEY_WX_CLOUD, cur.optInt("cloud_cover", 0))
                            .putFloat(KEY_WX_PRECIP, (float) cur.optDouble("precipitation", 0))
                            .putFloat(KEY_WX_WIND, (float) cur.optDouble("wind_speed_10m", 0))
                            .putInt(KEY_WX_SUNRISE, sunrise)
                            .putInt(KEY_WX_SUNSET, sunset)
                            .putLong(KEY_WX_AT, System.currentTimeMillis())
                            .apply();
                    updateAll(app);
                } catch (Exception ignored) {
                    // Cuaca gagal: ambience memakai data cuaca lama secara visual saja.
                } finally {
                    if (conn != null) conn.disconnect();
                }
            }
        }).start();
    }

    private static int minutesOf(JSONArray arr, int fallback) {
        try {
            if (arr == null || arr.length() == 0) return fallback;
            String iso = arr.optString(0, "");
            int t = iso.indexOf('T');
            if (t < 0 || iso.length() < t + 6) return fallback;
            int h = Integer.parseInt(iso.substring(t + 1, t + 3));
            int m = Integer.parseInt(iso.substring(t + 4, t + 6));
            return h * 60 + m;
        } catch (Exception e) {
            return fallback;
        }
    }
}
