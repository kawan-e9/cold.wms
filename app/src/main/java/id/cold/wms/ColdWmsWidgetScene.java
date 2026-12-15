package id.cold.wms;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Shader;

/** Background bitmap native App Widget Cold WMS v4.8.
 *
 *  Desain Sailfish sederhana: ambience cuaca gelap dan samar agar teks
 *  putih selalu kontras. Matahari/bulan, awan, hujan, salju, kabut, dan
 *  bintang hanya petunjuk halus; tidak ada gambar kendaraan atau adegan
 *  ilustrasi yang menenggelamkan isi. Progres rit ditampilkan sebagai
 *  satu garis tipis di tepi bawah: 0/10 kosong, 5/10 separuh, 10/10
 *  penuh. Teks 상차 완료 · Selesai ditampilkan layout widget.
 *
 *  RemoteViews tidak menjalankan animasi kanvas terus-menerus. Bitmap
 *  digambar ulang saat data/cuaca berubah, refresh diketuk, dan tik
 *  hemat berkala; parameter frame menggeser ambience antar pembaruan. */
public final class ColdWmsWidgetScene {

    public static final int KIND_STRIP = 0;    // 4x1 memanjang
    public static final int KIND_MINI = 1;     // 2x1 ringkas
    public static final int KIND_COMPACT = 2;  // 2x2
    public static final int KIND_WIDE = 3;     // 4x2 berikutnya
    public static final int KIND_LIST = 4;     // 4x3 antrean
    public static final int KIND_STOCK = 5;    // 4x2 stok & progres

    /** Data background; diisi dari SharedPreferences oleh provider. */
    public static final class Data {
        public boolean hasData;
        public int ritSelesai;
        public int ritTotal;
        public int weatherCode = -1;   // WMO, -1 = belum terambil
        public int isDay = -1;
        public int cloudCover;         // persen
        public double precip;          // mm
        public double wind;            // km/jam
        public int sunriseMin = 456;   // menit sejak tengah malam KST
        public int sunsetMin = 1038;
        public int nowMin = 720;
        public long frame;             // langkah ambience antar pembaruan
        public int kind = KIND_WIDE;
    }

    private ColdWmsWidgetScene() {}

    // ---------- logika murni (diuji di JVM tanpa Android) ----------

    /** Mode cuaca dari kode WMO, sama dengan sky.js. */
    public static String modeOf(int code) {
        if (code == 71 || code == 73 || code == 75 || code == 77 || code == 85 || code == 86) return "snow";
        if (code == 95 || code == 96 || code == 99) return "thunder";
        if (code == 51 || code == 53 || code == 55 || code == 61 || code == 63 || code == 65
                || code == 66 || code == 67 || code == 80 || code == 81 || code == 82) return "rain";
        if (code == 45 || code == 48) return "fog";
        if (code == 2 || code == 3) return "cloud";
        return "clear";
    }

    /** Fase langit dari jam + matahari terbit/terbenam, sama dengan sky.js. */
    public static String phaseOf(int nowMin, int sunriseMin, int sunsetMin) {
        if (nowMin < sunriseMin - 45 || nowMin >= sunsetMin + 30) return "night";
        if (nowMin < sunriseMin + 60) return "dawn";
        if (nowMin >= sunsetMin - 72) return "dusk";
        return "day";
    }

    /** Fraksi progres 0..1; total 0 berarti belum ada rit (0). */
    public static double progressFraction(int selesai, int total) {
        if (total <= 0) return 0.0;
        double f = (double) selesai / (double) total;
        if (f < 0) return 0.0;
        if (f > 1) return 1.0;
        return f;
    }

    public static boolean isDone(int selesai, int total) {
        return total > 0 && selesai >= total;
    }

    /** Geometri garis progres Sailfish sebagai fraksi lebar widget. */
    public static double progressLineStartFraction(int kind) {
        return kind == KIND_STRIP || kind == KIND_MINI ? 0.035 : 0.045;
    }

    public static double progressLineEndFraction(int kind) {
        return kind == KIND_STRIP || kind == KIND_MINI ? 0.965 : 0.955;
    }

    /** Ujung isi garis: awal saat 0/10, tengah saat 5/10, penuh 10/10. */
    public static double progressLineFillEndFraction(int selesai, int total, int kind) {
        double start = progressLineStartFraction(kind);
        double end = progressLineEndFraction(kind);
        return start + (end - start) * progressFraction(selesai, total);
    }

    /** Garis selalu di tepi bawah, di bawah blok teks. */
    public static double progressLineYFraction(int kind) {
        return kind == KIND_STRIP || kind == KIND_MINI ? 0.935 : 0.955;
    }

    /** Palet Sailfish selalu gelap {atas, bawah, aksen} agar teks putih
     *  dan hijau muda kontras pada semua cuaca/fase. */
    public static int[] paletteFor(String mode, String phase) {
        if ("rain".equals(mode) || "thunder".equals(mode)) {
            return new int[]{0xFF0B1724, 0xFF1D3448, 0xFF7DD3FC};
        }
        if ("snow".equals(mode)) return new int[]{0xFF101D2B, 0xFF29445C, 0xFFBAE6FD};
        if ("fog".equals(mode)) return new int[]{0xFF121E28, 0xFF2B3E4C, 0xFFCBD5E1};
        if ("cloud".equals(mode)) {
            if ("night".equals(phase)) return new int[]{0xFF08111F, 0xFF1B2C42, 0xFF93C5FD};
            return new int[]{0xFF0E2236, 0xFF274A66, 0xFFBAE6FD};
        }
        if ("night".equals(phase)) return new int[]{0xFF050D1A, 0xFF142A46, 0xFFFDE68A};
        if ("dawn".equals(phase)) return new int[]{0xFF171A33, 0xFF4A3550, 0xFFFDBA74};
        if ("dusk".equals(phase)) return new int[]{0xFF19132E, 0xFF4A2C46, 0xFFFDA4AF};
        return new int[]{0xFF0A2438, 0xFF1E4A63, 0xFFFDE68A};
    }

    /** Luminansi relatif kasar 0..1 untuk uji kontras palet gelap. */
    public static double luminance(int argb) {
        double r = ((argb >> 16) & 0xFF) / 255.0;
        double g = ((argb >> 8) & 0xFF) / 255.0;
        double b = (argb & 0xFF) / 255.0;
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }

    /** Label cuaca Bahasa Indonesia dari kode WMO, sama dengan sky.js. */
    public static String conditionLabel(int code) {
        switch (code) {
            case 0: return "cerah";
            case 1: return "sebagian cerah";
            case 2: return "berawan sebagian";
            case 3: return "berawan";
            case 45: return "berkabut";
            case 48: return "kabut membeku";
            case 51: return "gerimis ringan";
            case 53: return "gerimis";
            case 55: return "gerimis lebat";
            case 61: return "hujan ringan";
            case 63: return "hujan";
            case 65: return "hujan lebat";
            case 66: return "hujan membeku";
            case 67: return "hujan membeku lebat";
            case 71: return "salju ringan";
            case 73: return "salju";
            case 75: return "salju lebat";
            case 77: return "butiran salju";
            case 80: return "hujan sesaat ringan";
            case 81: return "hujan sesaat";
            case 82: return "hujan sesaat lebat";
            case 85: return "salju sesaat";
            case 86: return "salju sesaat lebat";
            case 95: return "badai petir";
            case 96: return "badai petir beres";
            case 99: return "badai petir beres lebat";
            default: return "tidak dikenal";
        }
    }

    // ---------- gambar bitmap ----------

    private static float rnd(int seed) {
        int x = seed * 1103515245 + 12345;
        x = (x >>> 16) & 0x7fff;
        return x / 32767f;
    }

    private static Paint paint(int color) {
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setColor(color);
        return p;
    }

    public static Bitmap render(int width, int height, Data d) {
        Bitmap bmp = Bitmap.createBitmap(Math.max(2, width), Math.max(2, height),
                Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(bmp);
        float W = width, H = height;
        String mode = d.weatherCode >= 0 ? modeOf(d.weatherCode) : "cloud";
        String phase = phaseOf(d.nowMin, d.sunriseMin, d.sunsetMin);
        int[] pal = paletteFor(mode, phase);
        boolean strip = d.kind == KIND_STRIP || d.kind == KIND_MINI;
        long frame = d.frame;

        // Sudut membulat widget.
        Path clip = new Path();
        float radius = Math.min(H * 0.18f, W * 0.08f);
        clip.addRoundRect(new RectF(0, 0, W, H), radius, radius, Path.Direction.CW);
        c.clipPath(clip);

        // Ambience Sailfish: gradasi gelap diagonal, bukan langit terang.
        Paint bg = new Paint();
        bg.setShader(new LinearGradient(0, 0, W, H, pal[0], pal[1], Shader.TileMode.CLAMP));
        c.drawRect(0, 0, W, H, bg);

        // Cahaya aksen sangat samar di kanan atas, jauh dari teks utama.
        Paint aura = new Paint(Paint.ANTI_ALIAS_FLAG);
        int auraColor = (0x38 << 24) | (pal[2] & 0x00FFFFFF);
        aura.setShader(new android.graphics.RadialGradient(
                W * 0.92f, H * 0.02f, Math.max(W, H) * 0.58f,
                auraColor, 0x00000000, Shader.TileMode.CLAMP));
        c.drawRect(0, 0, W, H, aura);

        // Bintang hanya malam cerah, kecil dan samar.
        if ("night".equals(phase) && "clear".equals(mode)) {
            for (int i = 0; i < 34; i++) {
                float sx = rnd(i * 7 + 1) * W;
                float sy = rnd(i * 13 + 5) * H * 0.72f;
                int a = 45 + (int) (75 * Math.abs(Math.sin(frame * 0.7 + i)));
                c.drawCircle(sx, sy, Math.max(1f, H * 0.005f), paint((a << 24) | 0xFFF6C8));
            }
        }

        // Matahari/bulan kecil samar mengikuti jam; tidak berebut teks.
        double dayLen = Math.max(1, d.sunsetMin - d.sunriseMin);
        double t = "night".equals(phase)
                ? Math.min(1, Math.max(0, ((d.nowMin - d.sunsetMin + 1440) % 1440)
                        / Math.max(1, 1440 - dayLen)))
                : Math.min(1, Math.max(0, (d.nowMin - d.sunriseMin) / dayLen));
        float orbX = (float) (W * (0.70 + t * 0.22));
        float orbY = H * (strip ? 0.28f : 0.18f);
        float orbR = Math.max(6f, Math.min(H * (strip ? 0.16f : 0.09f), W * 0.045f));
        boolean dimOrb = "rain".equals(mode) || "thunder".equals(mode)
                || "cloud".equals(mode) || "fog".equals(mode);
        int orbColor = dimOrb ? 0x38F5E7B8
                : "night".equals(phase) ? 0xBFFDF6D8 : 0xCFFFD94D;
        c.drawCircle(orbX, orbY, orbR, paint(orbColor));
        if ("night".equals(phase) && !dimOrb) {
            c.drawCircle(orbX + orbR * 0.42f, orbY - orbR * 0.28f,
                    orbR * 0.82f, paint(pal[0]));
        }

        // Awan sebagai pita horizontal translusen ala ambience.
        int clouds = "fog".equals(mode) ? 5
                : Math.max("clear".equals(mode) ? 1 : 2, Math.round(d.cloudCover / 24f));
        Paint cloudPaint = paint("night".equals(phase) ? 0x2EDCE8F5 : 0x38FFFFFF);
        for (int i = 0; i < clouds; i++) {
            float cw = W * (0.22f + rnd(i * 3 + 2) * 0.24f);
            float cx = (float) (((rnd(i * 11 + 4) * 1.25
                    + (frame % 997) * 0.003 * (1 + d.wind / 24.0)) % 1.25 - 0.12) * W);
            float cy = H * (0.08f + rnd(i * 17 + 6) * 0.42f);
            float ch = Math.max(5f, H * 0.045f);
            c.drawOval(new RectF(cx, cy, cx + cw, cy + ch), cloudPaint);
            c.drawOval(new RectF(cx + cw * 0.20f, cy - ch * 0.45f,
                    cx + cw * 0.74f, cy + ch * 0.55f), cloudPaint);
        }

        // Presipitasi/kabut samar; cukup terbaca sebagai cuaca.
        if ("rain".equals(mode) || "thunder".equals(mode)) {
            Paint rain = paint(0x66C8E2F5);
            rain.setStrokeWidth(Math.max(1.2f, H * 0.006f));
            double slant = Math.max(-8, Math.min(8, d.wind / 4.0));
            for (int i = 0; i < 44; i++) {
                float rx = ((rnd(i * 19 + 3) + (frame % 89) * 0.009f) % 1f) * W;
                float ry = ((rnd(i * 23 + 8) + (frame % 61) * 0.014f) % 1f) * H * 0.86f;
                c.drawLine(rx, ry, (float) (rx - 3 - slant), ry + H * 0.075f, rain);
            }
            if ("thunder".equals(mode)) {
                // Kilat hanya pendaran aksen, tanpa ikon petir besar.
                Paint flash = paint(0x2EFFF3A3);
                c.drawRect(0, 0, W, H * 0.55f, flash);
            }
        } else if ("snow".equals(mode)) {
            for (int i = 0; i < 52; i++) {
                float sx = ((rnd(i * 29 + 2)
                        + (float) Math.sin(frame * 0.6 + i) * 0.006f) % 1f) * W;
                float sy = ((rnd(i * 31 + 7) + (frame % 97) * 0.008f) % 1f) * H * 0.88f;
                c.drawCircle(sx, sy, Math.max(1.4f, H * 0.008f) * (0.6f + rnd(i + 40)),
                        paint(0x99FFFFFF));
            }
        } else if ("fog".equals(mode)) {
            for (int i = 0; i < 4; i++) {
                float fy = H * (0.24f + i * 0.16f);
                float off = ((frame % 211) * 0.002f + rnd(i * 7)) % 1f;
                c.drawOval(new RectF(-W * 0.18f + off * W * 0.24f, fy,
                        W * 0.72f + off * W * 0.24f, fy + H * 0.09f),
                        paint(0x38E8F0F2));
            }
        }

        // Scrim tipis merata: jaminan kontras teks di semua ambience.
        Paint scrim = new Paint();
        scrim.setShader(new LinearGradient(0, 0, W * 0.78f, H,
                0x66040B14, 0x14040B14, Shader.TileMode.CLAMP));
        c.drawRect(0, 0, W, H, scrim);

        drawProgressLine(c, W, H, d);
        return bmp;
    }

    /** Satu garis tipis Sailfish: rel samar, isi mint, titik ujung. */
    private static void drawProgressLine(Canvas c, float W, float H, Data d) {
        float startX = (float) (W * progressLineStartFraction(d.kind));
        float endX = (float) (W * progressLineEndFraction(d.kind));
        float fillX = (float) (W * progressLineFillEndFraction(
                d.ritSelesai, d.ritTotal, d.kind));
        float y = (float) (H * progressLineYFraction(d.kind));
        boolean done = d.hasData && isDone(d.ritSelesai, d.ritTotal);
        float stroke = Math.max(2f, Math.min(4f, H * 0.025f));

        Paint track = paint(0x4DFFFFFF);
        track.setStrokeWidth(stroke);
        track.setStrokeCap(Paint.Cap.ROUND);
        c.drawLine(startX, y, endX, y, track);

        if (d.hasData && fillX > startX) {
            Paint glow = paint(done ? 0x5534D399 : 0x4038BDF8);
            glow.setStrokeWidth(stroke * 2.6f);
            glow.setStrokeCap(Paint.Cap.ROUND);
            c.drawLine(startX, y, fillX, y, glow);

            Paint fill = paint(done ? 0xFF34D399 : 0xFF5EEAD4);
            fill.setStrokeWidth(stroke);
            fill.setStrokeCap(Paint.Cap.ROUND);
            c.drawLine(startX, y, fillX, y, fill);
            c.drawCircle(fillX, y, stroke * 1.05f, paint(0xFFFFFFFF));
        } else {
            c.drawCircle(startX, y, stroke * 0.9f, paint(0x99FFFFFF));
        }
    }
}
