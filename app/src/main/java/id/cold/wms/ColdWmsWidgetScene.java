package id.cold.wms;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Shader;

/** Background bitmap native App Widget Cold WMS v4.15.
 *
 *  Desain glass ala OriginOS: kaca buram gelap elegan khusus widget.
 *  Lapisan frost translusen, sheen diagonal sangat halus, highlight
 *  tepi tipis, sudut membulat besar, dan bayangan dalam lembut.
 *  Cuaca/jam tetap interaktif di dalam kaca secara samar: gradasi
 *  langit, pendaran matahari/bulan, awan, hujan, salju, kabut, dan
 *  bintang hanya petunjuk halus; tanpa teks cuaca/suhu/lokasi/live
 *  dan tanpa gambar kendaraan. Progres rit satu garis tipis elegan
 *  di tepi bawah: 0/10 kosong, 5/10 separuh, 10/10 penuh.
 *  Teks 상차 완료 · Selesai ditampilkan layout widget.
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

    /** Geometri garis progres glass sebagai fraksi lebar widget. */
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

    /** Palet kaca selalu gelap {atas, bawah, aksen} agar teks putih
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

    /** Radius sudut kaca OriginOS: membulat besar, proporsional. */
    public static double glassRadiusFraction() {
        return 0.16;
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

        // Sudut membulat besar ala kartu glass OriginOS.
        Path clip = new Path();
        float radius = (float) Math.min(H * glassRadiusFraction() * 1.6,
                W * glassRadiusFraction());
        radius = Math.max(radius, Math.min(H, W) * 0.14f);
        clip.addRoundRect(new RectF(0, 0, W, H), radius, radius, Path.Direction.CW);
        c.clipPath(clip);

        // Isi kaca: gradasi langit cuaca/jam tiga titik, lembut.
        Paint bg = new Paint();
        bg.setShader(new LinearGradient(0, 0, W * 0.35f, H,
                new int[]{pal[0], pal[1], pal[0]},
                new float[]{0f, 0.62f, 1f}, Shader.TileMode.CLAMP));
        c.drawRect(0, 0, W, H, bg);

        // Pendaran warna cuaca di dalam kaca: dua blob radial sangat
        // samar, aksen kanan atas dan pantulan bawah kiri.
        Paint aura = new Paint(Paint.ANTI_ALIAS_FLAG);
        int auraColor = (0x30 << 24) | (pal[2] & 0x00FFFFFF);
        aura.setShader(new android.graphics.RadialGradient(
                W * 0.90f, H * 0.0f, Math.max(W, H) * 0.62f,
                auraColor, 0x00000000, Shader.TileMode.CLAMP));
        c.drawRect(0, 0, W, H, aura);
        Paint aura2 = new Paint(Paint.ANTI_ALIAS_FLAG);
        aura2.setShader(new android.graphics.RadialGradient(
                W * 0.04f, H * 1.02f, Math.max(W, H) * 0.55f,
                0x1E7DD3FC, 0x00000000, Shader.TileMode.CLAMP));
        c.drawRect(0, 0, W, H, aura2);

        // Bintang hanya malam cerah, kecil dan samar di balik kaca.
        if ("night".equals(phase) && "clear".equals(mode)) {
            for (int i = 0; i < 26; i++) {
                float sx = rnd(i * 7 + 1) * W;
                float sy = rnd(i * 13 + 5) * H * 0.70f;
                int a = 34 + (int) (58 * Math.abs(Math.sin(frame * 0.7 + i)));
                c.drawCircle(sx, sy, Math.max(1f, H * 0.004f), paint((a << 24) | 0xFFF6C8));
            }
        }

        // Matahari/bulan sebagai pendaran lembut mengikuti jam, inti
        // kecil samar; tidak berebut teks.
        double dayLen = Math.max(1, d.sunsetMin - d.sunriseMin);
        double t = "night".equals(phase)
                ? Math.min(1, Math.max(0, ((d.nowMin - d.sunsetMin + 1440) % 1440)
                        / Math.max(1, 1440 - dayLen)))
                : Math.min(1, Math.max(0, (d.nowMin - d.sunriseMin) / dayLen));
        float orbX = (float) (W * (0.72 + t * 0.20));
        float orbY = H * (strip ? 0.30f : 0.18f);
        float orbR = Math.max(5f, Math.min(H * (strip ? 0.13f : 0.07f), W * 0.038f));
        boolean dimOrb = "rain".equals(mode) || "thunder".equals(mode)
                || "cloud".equals(mode) || "fog".equals(mode);
        int glowColor = dimOrb ? 0x26F5E7B8
                : "night".equals(phase) ? 0x40FDF6D8 : 0x4DFFD94D;
        Paint orbGlow = new Paint(Paint.ANTI_ALIAS_FLAG);
        orbGlow.setShader(new android.graphics.RadialGradient(
                orbX, orbY, orbR * 4.2f, glowColor, 0x00000000,
                Shader.TileMode.CLAMP));
        c.drawCircle(orbX, orbY, orbR * 4.2f, orbGlow);
        int orbColor = dimOrb ? 0x30F5E7B8
                : "night".equals(phase) ? 0xA6FDF6D8 : 0xB3FFD94D;
        c.drawCircle(orbX, orbY, orbR, paint(orbColor));
        if ("night".equals(phase) && !dimOrb) {
            c.drawCircle(orbX + orbR * 0.42f, orbY - orbR * 0.28f,
                    orbR * 0.82f, paint(pal[0]));
        }

        // Awan: pita buram berlapis sangat samar ala frost.
        int clouds = "fog".equals(mode) ? 4
                : Math.max("clear".equals(mode) ? 1 : 2, Math.round(d.cloudCover / 28f));
        for (int i = 0; i < clouds; i++) {
            float cw = W * (0.24f + rnd(i * 3 + 2) * 0.22f);
            float cx = (float) (((rnd(i * 11 + 4) * 1.25
                    + (frame % 997) * 0.003 * (1 + d.wind / 24.0)) % 1.25 - 0.12) * W);
            float cy = H * (0.08f + rnd(i * 17 + 6) * 0.40f);
            float ch = Math.max(5f, H * 0.05f);
            // Tiga lapisan oval membesar-memudar = kesan blur kaca.
            c.drawOval(new RectF(cx - cw * 0.06f, cy - ch * 0.35f,
                    cx + cw * 1.06f, cy + ch * 1.35f), paint(0x14FFFFFF));
            c.drawOval(new RectF(cx, cy, cx + cw, cy + ch), paint(0x22FFFFFF));
            c.drawOval(new RectF(cx + cw * 0.20f, cy - ch * 0.45f,
                    cx + cw * 0.74f, cy + ch * 0.55f), paint(0x2BFFFFFF));
        }

        // Presipitasi/kabut sangat halus di dalam kaca.
        if ("rain".equals(mode) || "thunder".equals(mode)) {
            Paint rain = paint(0x4DC8E2F5);
            rain.setStrokeWidth(Math.max(1f, H * 0.005f));
            rain.setStrokeCap(Paint.Cap.ROUND);
            double slant = Math.max(-8, Math.min(8, d.wind / 4.0));
            for (int i = 0; i < 34; i++) {
                float rx = ((rnd(i * 19 + 3) + (frame % 89) * 0.009f) % 1f) * W;
                float ry = ((rnd(i * 23 + 8) + (frame % 61) * 0.014f) % 1f) * H * 0.84f;
                c.drawLine(rx, ry, (float) (rx - 2.5 - slant), ry + H * 0.06f, rain);
            }
            if ("thunder".equals(mode)) {
                Paint flash = paint(0x1FFFF3A3);
                c.drawRect(0, 0, W, H * 0.55f, flash);
            }
        } else if ("snow".equals(mode)) {
            for (int i = 0; i < 40; i++) {
                float sx = ((rnd(i * 29 + 2)
                        + (float) Math.sin(frame * 0.6 + i) * 0.006f) % 1f) * W;
                float sy = ((rnd(i * 31 + 7) + (frame % 97) * 0.008f) % 1f) * H * 0.86f;
                c.drawCircle(sx, sy, Math.max(1.2f, H * 0.007f) * (0.6f + rnd(i + 40)),
                        paint(0x7AFFFFFF));
            }
        } else if ("fog".equals(mode)) {
            for (int i = 0; i < 4; i++) {
                float fy = H * (0.24f + i * 0.16f);
                float off = ((frame % 211) * 0.002f + rnd(i * 7)) % 1f;
                c.drawOval(new RectF(-W * 0.18f + off * W * 0.24f, fy,
                        W * 0.72f + off * W * 0.24f, fy + H * 0.10f),
                        paint(0x2AE8F0F2));
            }
        }

        drawFrostedGlass(c, W, H);
        drawProgressLine(c, W, H, d);
        drawEdgeHighlight(c, W, H, radius);
        return bmp;
    }

    /** Lapisan kaca buram OriginOS: frost translusen dari atas, sheen
     *  diagonal bertepi lembut, bayangan dalam bawah, scrim kontras
     *  tipis di sisi teks. Semua sangat samar, tidak ramai. */
    private static void drawFrostedGlass(Canvas c, float W, float H) {
        // Frost: putih translusen kuat di atas, memudar ke tengah,
        // sedikit kembali di bawah (pantulan dasar kaca).
        Paint frost = new Paint();
        frost.setShader(new LinearGradient(0, 0, 0, H,
                new int[]{0x33FFFFFF, 0x12FFFFFF, 0x08FFFFFF, 0x1AFFFFFF},
                new float[]{0f, 0.34f, 0.72f, 1f}, Shader.TileMode.CLAMP));
        c.drawRect(0, 0, W, H, frost);

        // Sheen diagonal: pita cahaya miring berlapis memudar.
        float sheenW = W * 0.34f;
        for (int i = 0; i < 5; i++) {
            float inset = i * sheenW * 0.10f;
            int alpha = 0x0A + i * 0x05;
            Path sheen = new Path();
            sheen.moveTo(W * 0.34f + inset, 0);
            sheen.lineTo(W * 0.34f + sheenW - inset, 0);
            sheen.lineTo(W * 0.10f + sheenW - inset, H);
            sheen.lineTo(W * 0.10f + inset, H);
            sheen.close();
            c.drawPath(sheen, paint((alpha << 24) | 0xFFFFFF));
        }

        // Bayangan dalam sangat tipis di dasar + cahaya dalam di atas.
        Paint innerBottom = new Paint();
        innerBottom.setShader(new LinearGradient(0, H * 0.72f, 0, H,
                0x00000000, 0x30040B14, Shader.TileMode.CLAMP));
        c.drawRect(0, H * 0.72f, W, H, innerBottom);
        Paint innerTop = new Paint();
        innerTop.setShader(new LinearGradient(0, 0, 0, H * 0.20f,
                0x2EFFFFFF, 0x00FFFFFF, Shader.TileMode.CLAMP));
        c.drawRect(0, 0, W, H * 0.20f, innerTop);

        // Scrim kontras tipis merata dari kiri: jaminan teks putih.
        Paint scrim = new Paint();
        scrim.setShader(new LinearGradient(0, 0, W * 0.82f, H,
                0x47040B14, 0x0D040B14, Shader.TileMode.CLAMP));
        c.drawRect(0, 0, W, H, scrim);
    }

    /** Highlight tepi kaca: garis perimeter translusen, terang di
     *  atas memudar ke bawah, plus specular tipis di tepi atas. */
    private static void drawEdgeHighlight(Canvas c, float W, float H, float radius) {
        float inset = Math.max(0.75f, Math.min(W, H) * 0.004f);
        Paint edge = new Paint(Paint.ANTI_ALIAS_FLAG);
        edge.setStyle(Paint.Style.STROKE);
        edge.setStrokeWidth(Math.max(1f, Math.min(W, H) * 0.006f));
        edge.setShader(new LinearGradient(0, 0, 0, H,
                new int[]{0x8CFFFFFF, 0x33FFFFFF, 0x1AFFFFFF},
                new float[]{0f, 0.45f, 1f}, Shader.TileMode.CLAMP));
        c.drawRoundRect(new RectF(inset, inset, W - inset, H - inset),
                radius - inset, radius - inset, edge);

        // Specular: lengkung cahaya halus mengikuti tepi atas.
        Paint specular = new Paint(Paint.ANTI_ALIAS_FLAG);
        specular.setStyle(Paint.Style.STROKE);
        specular.setStrokeWidth(Math.max(1.4f, Math.min(W, H) * 0.010f));
        specular.setStrokeCap(Paint.Cap.ROUND);
        specular.setShader(new LinearGradient(W * 0.08f, 0, W * 0.92f, 0,
                new int[]{0x00FFFFFF, 0xB3FFFFFF, 0x00FFFFFF},
                new float[]{0f, 0.5f, 1f}, Shader.TileMode.CLAMP));
        float si = inset * 2.2f;
        c.drawArc(new RectF(si, si, W - si, H - si), 198f, 144f, false, specular);
    }

    /** Satu garis tipis elegan: rel samar, isi mint, titik ujung. */
    private static void drawProgressLine(Canvas c, float W, float H, Data d) {
        float startX = (float) (W * progressLineStartFraction(d.kind));
        float endX = (float) (W * progressLineEndFraction(d.kind));
        float fillX = (float) (W * progressLineFillEndFraction(
                d.ritSelesai, d.ritTotal, d.kind));
        float y = (float) (H * progressLineYFraction(d.kind));
        boolean done = d.hasData && isDone(d.ritSelesai, d.ritTotal);
        float stroke = Math.max(1.8f, Math.min(3.2f, H * 0.020f));

        Paint track = paint(0x38FFFFFF);
        track.setStrokeWidth(stroke);
        track.setStrokeCap(Paint.Cap.ROUND);
        c.drawLine(startX, y, endX, y, track);

        if (d.hasData && fillX > startX) {
            Paint glow = paint(done ? 0x4034D399 : 0x3338BDF8);
            glow.setStrokeWidth(stroke * 2.8f);
            glow.setStrokeCap(Paint.Cap.ROUND);
            c.drawLine(startX, y, fillX, y, glow);

            Paint fill = paint(done ? 0xFF34D399 : 0xFF5EEAD4);
            fill.setStrokeWidth(stroke);
            fill.setStrokeCap(Paint.Cap.ROUND);
            c.drawLine(startX, y, fillX, y, fill);
            c.drawCircle(fillX, y, stroke * 1.0f, paint(0xFFFFFFFF));
        } else {
            c.drawCircle(startX, y, stroke * 0.85f, paint(0x99FFFFFF));
        }
    }
}
