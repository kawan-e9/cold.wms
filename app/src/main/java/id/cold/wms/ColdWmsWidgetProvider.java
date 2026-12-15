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


/** Basis semua varian App Widget Cold WMS v4.21. Varian terdaftar
 *  terpisah: strip 4x1, mini 2x1, ringkas 2x2, tegak 2x3, lebar 4x2 truk
 *  berikutnya, besar 4x3 daftar antrean, stok/progres 4x2.
 *  Background bitmap native tekstur kartu aplikasi dalam: putih
 *  kebiruan datar, border slate lembut, sudut membulat, tanpa
 *  efek cahaya, tanpa adegan latar dinamis dan tanpa gambar
 *  kendaraan, dengan garis progres tipis mengikuti rit (0/10 kosong,
 *  5/10 separuh, 10/10 penuh + 상차 완료 · Selesai). Ketuk widget
 *  membuka aplikasi ke Dispatch; tombol refresh menggambar ulang
 *  data tersimpan. Tanpa data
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
            // Refresh/tik: gambar ulang semua varian dari data tersimpan.
            ColdWmsWidgetStore.updateAll(context);
        }
    }

    static int kindFor(Class<?> providerClass) {
        if (providerClass == ColdWmsWidgetStripProvider.class) return ColdWmsWidgetScene.KIND_STRIP;
        if (providerClass == ColdWmsWidgetMiniProvider.class) return ColdWmsWidgetScene.KIND_MINI;
        if (providerClass == ColdWmsWidgetCompactProvider.class) return ColdWmsWidgetScene.KIND_COMPACT;
        if (providerClass == ColdWmsWidgetTallProvider.class) return ColdWmsWidgetScene.KIND_COMPACT;
        if (providerClass == ColdWmsWidgetWideProvider.class) return ColdWmsWidgetScene.KIND_WIDE;
        if (providerClass == ColdWmsWidgetListProvider.class) return ColdWmsWidgetScene.KIND_LIST;
        return ColdWmsWidgetScene.KIND_STOCK;
    }

    static int layoutFor(Class<?> providerClass) {
        if (providerClass == ColdWmsWidgetStripProvider.class) return R.layout.widget_cold_wms_strip;
        if (providerClass == ColdWmsWidgetMiniProvider.class) return R.layout.widget_cold_wms_mini;
        if (providerClass == ColdWmsWidgetCompactProvider.class) return R.layout.widget_cold_wms_compact;
        if (providerClass == ColdWmsWidgetTallProvider.class) return R.layout.widget_cold_wms_tall;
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
            case ColdWmsWidgetScene.KIND_COMPACT: wDp = 148; hDp = 146; break;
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

    /** Fallback kartu terang terbaca bila layout/bitmap/data
     *  widget gagal: tidak pernah blank kosong ke launcher. */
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

        // Kartu aplikasi dalam + garis progres sebagai background full.
        try {
            ColdWmsWidgetScene.Data d = new ColdWmsWidgetScene.Data();
            d.hasData = hasData;
            d.ritSelesai = selesai;
            d.ritTotal = total;
            d.kind = kind;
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

        // Tombol refresh pil putih: gambar ulang data tersimpan.
        Intent refresh = new Intent(context, providerClass);
        refresh.setAction(ColdWmsWidgetStore.ACTION_REFRESH);
        PendingIntent refreshPending = PendingIntent.getBroadcast(
                context, providerClass.hashCode() + 77, refresh,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        try { views.setOnClickPendingIntent(R.id.widget_refresh, refreshPending); }
        catch (Exception ignored) {}

        // Keadaan selesai v4.19: satu pesan selesai saja di semua
        // varian. Field jurusan/estimasi/antrean yang dulu mengulang
        // pesan yang sama disembunyikan di bawah, bukan ditulis ulang.
        // Khusus 2x2 pesan diputus dua baris eksplisit: maxLines=1
        // tanpa ellipsis dulu memotong kata "Selesai" di launcher
        // Wahyu walau ruang vertikal masih banyak.
        setVisibility(views, R.id.widget_done, View.GONE);
        if (done) {
            String doneText;
            if (kind == ColdWmsWidgetScene.KIND_STRIP) {
                doneText = "상차 완료 · Selesai · Rit " + selesai + "/" + total;
            } else if (kind == ColdWmsWidgetScene.KIND_MINI) {
                doneText = "상차 완료 · " + selesai + "/" + total;
            } else if (kind == ColdWmsWidgetScene.KIND_COMPACT) {
                doneText = "상차 완료 ·\nSelesai";
            } else {
                doneText = "상차 완료 · Selesai";
            }
            setText(views, R.id.widget_done, doneText);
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
        setText(views, R.id.widget_queue, "Sisa " + antrean + " truk/rit");
        setText(views, R.id.widget_progress_text,
                kind == ColdWmsWidgetScene.KIND_COMPACT
                        ? "Rit " + selesai + "/" + total + " · " + persen + "%"
                        : "Rit " + selesai + "/" + total + " (" + persen + "%)");
        try { views.setProgressBar(R.id.widget_progress, 100, persen, false); }
        catch (Exception ignored) {}

        // Ukuran field utama lebar direset; keadaan selesai mengecilkan
        // sedikit agar pesan utuh tidak kena ellipsis di samping 0 truk.
        try { views.setTextViewTextSize(R.id.widget_next_center,
                android.util.TypedValue.COMPLEX_UNIT_SP, 25f); }
        catch (Exception ignored) {}
        // Reset visibilitas field inti sebelum keadaan khusus.
        setVisibility(views, R.id.widget_next_center, View.VISIBLE);
        setVisibility(views, R.id.widget_next_eta, View.VISIBLE);
        setVisibility(views, R.id.widget_next_detail, View.VISIBLE);
        // Baris antrean mengulang angka sisa truk: tetap disembunyikan.
        setVisibility(views, R.id.widget_queue, View.GONE);
        setVisibility(views, R.id.widget_progress_text, View.VISIBLE);

        if (done) {
            // Satu pesan selesai; angka rit hanya di baris progres
            // (atau menyatu di baris tunggal strip/mini).
            if (kind == ColdWmsWidgetScene.KIND_STRIP
                    || kind == ColdWmsWidgetScene.KIND_MINI) {
                setVisibility(views, R.id.widget_data, View.GONE);
                setVisibility(views, R.id.widget_done, View.VISIBLE);
            } else if (kind == ColdWmsWidgetScene.KIND_COMPACT) {
                // Judul + 0 truk besar + Rit + satu pesan selesai.
                setVisibility(views, R.id.widget_next_center, View.GONE);
                setVisibility(views, R.id.widget_next_eta, View.GONE);
                setVisibility(views, R.id.widget_done, View.VISIBLE);
            } else if (kind == ColdWmsWidgetScene.KIND_WIDE) {
                try { views.setTextViewTextSize(R.id.widget_next_center,
                        android.util.TypedValue.COMPLEX_UNIT_SP, 20f); }
                catch (Exception ignored) {}
                setText(views, R.id.widget_next_center, "상차 완료 · Selesai");
                setVisibility(views, R.id.widget_next_eta, View.GONE);
                setVisibility(views, R.id.widget_next_detail, View.GONE);
                setVisibility(views, R.id.widget_queue, View.GONE);
            } else if (kind == ColdWmsWidgetScene.KIND_LIST) {
                setText(views, R.id.widget_next_eta, "상차 완료 · Selesai");
                setVisibility(views, R.id.widget_queue, View.GONE);
            } else {
                setVisibility(views, R.id.widget_next_center, View.GONE);
                setVisibility(views, R.id.widget_queue, View.GONE);
                setVisibility(views, R.id.widget_next_eta, View.GONE);
                setVisibility(views, R.id.widget_done, View.VISIBLE);
            }
        } else if (emptyQueue) {
            // Antrean kosong tetapi belum tentu semua rit selesai:
            // satu pesan saja, tanpa pengulangan di field lain.
            if (kind == ColdWmsWidgetScene.KIND_COMPACT
                    || kind == ColdWmsWidgetScene.KIND_WIDE
                    || kind == ColdWmsWidgetScene.KIND_STRIP
                    || kind == ColdWmsWidgetScene.KIND_MINI) {
                setText(views, R.id.widget_next_center, "Tidak ada truk menunggu");
                setVisibility(views, R.id.widget_next_eta, View.GONE);
                setVisibility(views, R.id.widget_next_detail, View.GONE);
                setVisibility(views, R.id.widget_queue, View.GONE);
            } else if (kind == ColdWmsWidgetScene.KIND_LIST) {
                setText(views, R.id.widget_next_eta, "Tidak ada truk menunggu");
                setVisibility(views, R.id.widget_queue, View.GONE);
            } else {
                setVisibility(views, R.id.widget_next_center, View.GONE);
                setVisibility(views, R.id.widget_queue, View.GONE);
                setText(views, R.id.widget_next_eta, "Tidak ada truk menunggu");
            }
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
            setVisibility(views, R.id.widget_next_detail,
                    detail.isEmpty() ? View.GONE : View.VISIBLE);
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
            // Baris antrean kosong tidak diisi pesan selesai/kosong:
            // pesan itu sudah tampil satu kali di field utama.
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
