package id.cold.wms;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Shader;

/** Adegan bitmap native untuk App Widget Cold WMS v4.7.
 *
 *  RemoteViews tidak bisa menjalankan kanvas animasi bebas terus-menerus,
 *  jadi langit cuaca + forklift memuat palet ke truk digambar sebagai
 *  bitmap native dan digambar ulang saat data/cuaca berubah, saat tombol
 *  refresh widget diketuk, dan berkala hemat (updatePeriodMillis /
 *  alarm tidak eksak 15 menit). Gerakan kecil antar pembaruan datang dari
 *  parameter frame: awan bergeser, hujan/salju berpindah, garpu forklift
 *  naik-turun, roda berputar. Ini bukan animasi 60fps dan tidak diklaim
 *  demikian.
 *
 *  Posisi forklift mengikuti progres rit hari ini:
 *  0/10 jauh dari truk, 5/10 di tengah, 10/10 berdekatan dengan palet
 *  masuk bak truk + penanda 상차 완료 / Selesai. */
public final class ColdWmsWidgetScene {

    public static final int KIND_STRIP = 0;    // 4x1 memanjang
    public static final int KIND_MINI = 1;     // 2x1 ringkas
    public static final int KIND_COMPACT = 2;  // 2x2
    public static final int KIND_WIDE = 3;     // 4x2 truk berikutnya
    public static final int KIND_LIST = 4;     // 4x3 antrean
    public static final int KIND_STOCK = 5;    // 4x2 stok & progres

    /** Data adegan; diisi dari SharedPreferences oleh provider. */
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
        public long frame;             // langkah animasi antar pembaruan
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

    /** Posisi tengah forklift sebagai fraksi lebar widget.
     *  0/10 -> jauh di kiri, 5/10 -> tengah, 10/10 -> berdekatan truk
     *  (lalu mundur sedikit saat selesai, palet sudah di bak). */
    public static double forkliftXFraction(int selesai, int total, int kind) {
        double f = progressFraction(selesai, total);
        double start = kind == KIND_STRIP || kind == KIND_MINI ? 0.565 : 0.17;
        double end = kind == KIND_STRIP || kind == KIND_MINI ? 0.665 : 0.50;
        double x = start + (end - start) * f;
        if (isDone(selesai, total)) x -= 0.045; // mundur sesudah 상차 완료
        return x;
    }

    /** Fraksi lebar yang ditempati unit forklift (satuan u), dibatasi
     *  lebar kanvas agar forklift+palet tidak keluar di rasio sempit. */
    public static double forkliftUnitFraction(double aspect, int kind) {
        boolean strip = kind == KIND_STRIP || kind == KIND_MINI;
        double byHeight = (strip ? 0.30 : 0.21) / Math.max(0.5, aspect);
        return Math.min(byHeight, strip ? 0.052 : 0.085);
    }

    /** Batas kanan palet forklift sebagai fraksi lebar (uji geometri):
     *  harus selalu di kiri bak truk dan di dalam kanvas. */
    public static double forkliftPalletRightFraction(int selesai, int total,
                                                     int kind, double aspect) {
        double cx = forkliftXFraction(selesai, total, kind);
        double u = forkliftUnitFraction(aspect, kind);
        double bodyW = u * 1.55;
        double mastX = cx + bodyW * 0.42;
        return mastX + u * 0.16 + u * 0.82;
    }

    /** Batas kiri forklift sebagai fraksi lebar (uji geometri). */
    public static double forkliftLeftFraction(int selesai, int total,
                                              int kind, double aspect) {
        double cx = forkliftXFraction(selesai, total, kind);
        double u = forkliftUnitFraction(aspect, kind);
        return cx - u * 1.55 * 0.55 - u * 0.16;
    }

    /** Batas kanan kabin truk sebagai fraksi lebar: selalu < 1. */
    public static double truckRightFraction(int kind) {
        return 0.972;
    }

    /** Batas kiri bak truk sebagai fraksi lebar. */
    public static double truckRearFraction(int kind) {
        return kind == KIND_STRIP || kind == KIND_MINI ? 0.815 : 0.69;
    }

    /** Palet warna langit {atas, bawah, tanah} per mode+fase. */
    public static int[] paletteFor(String mode, String phase) {
        if ("rain".equals(mode) || "thunder".equals(mode)) return new int[]{0xFF46586B, 0xFF7E93A6, 0xFF2E3A44};
        if ("snow".equals(mode)) return new int[]{0xFF93AEC6, 0xFFDCE9F2, 0xFFE8EFF5};
        if ("fog".equals(mode)) return new int[]{0xFF8CA0AB, 0xFFC3D0D4, 0xFF5E6E72};
        if ("cloud".equals(mode)) {
            if ("night".equals(phase)) return new int[]{0xFF1B2A44, 0xFF3A4E6B, 0xFF232D38};
            return new int[]{0xFF6E97B4, 0xFFB9D2E2, 0xFF44525E};
        }
        if ("night".equals(phase)) return new int[]{0xFF0B1730, 0xFF27405F, 0xFF1C2733};
        if ("dawn".equals(phase)) return new int[]{0xFF7E6AA8, 0xFFF2B183, 0xFF4A4250};
        if ("dusk".equals(phase)) return new int[]{0xFF4C3A6B, 0xFFE8907C, 0xFF3E3548};
        return new int[]{0xFF3E8CC4, 0xFFBFE3F5, 0xFF3D4E5C};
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
        float groundY = H * (strip ? 0.74f : 0.78f);
        long frame = d.frame;

        // Sudut membulat widget.
        Path clip = new Path();
        clip.addRoundRect(new RectF(0, 0, W, H), H * 0.16f, H * 0.16f, Path.Direction.CW);
        c.clipPath(clip);

        // Langit.
        Paint sky = new Paint();
        sky.setShader(new LinearGradient(0, 0, 0, groundY, pal[0], pal[1], Shader.TileMode.CLAMP));
        c.drawRect(0, 0, W, groundY + 2, sky);

        // Bintang malam cerah.
        if ("night".equals(phase) && "clear".equals(mode)) {
            for (int i = 0; i < 46; i++) {
                float sx = rnd(i * 7 + 1) * W;
                float sy = rnd(i * 13 + 5) * groundY * 0.72f;
                int a = 90 + (int) (140 * Math.abs(Math.sin(frame * 0.7 + i)));
                c.drawCircle(sx, sy, Math.max(1.2f, H * 0.006f), paint((a << 24) | 0xFFF6C8));
            }
        }

        // Matahari / bulan mengikuti jam terbit-terbenam.
        double dayLen = Math.max(1, d.sunsetMin - d.sunriseMin);
        double t = "night".equals(phase)
                ? Math.min(1, Math.max(0, ((d.nowMin - d.sunsetMin + 1440) % 1440) / Math.max(1, 1440 - dayLen)))
                : Math.min(1, Math.max(0, (d.nowMin - d.sunriseMin) / dayLen));
        float orbX = (float) (W * (0.10 + t * 0.72));
        float orbY = "night".equals(phase) ? H * 0.20f
                : (float) (groundY * (0.62 - Math.sin(t * Math.PI) * 0.42));
        float orbR = Math.max(9f, H * (strip ? 0.13f : 0.075f));
        boolean dimOrb = "rain".equals(mode) || "thunder".equals(mode)
                || "cloud".equals(mode) || "fog".equals(mode);
        Paint glow = new Paint(Paint.ANTI_ALIAS_FLAG);
        glow.setShader(new android.graphics.RadialGradient(orbX, orbY, orbR * 3.2f,
                "night".equals(phase) ? 0x66FDF6D8 : 0x88FFE182, 0x00FFE182,
                Shader.TileMode.CLAMP));
        if (!dimOrb) c.drawCircle(orbX, orbY, orbR * 3.2f, glow);
        c.drawCircle(orbX, orbY, orbR,
                paint(dimOrb ? 0x55F5E7B8 : "night".equals(phase) ? 0xFFFDF6D8 : 0xFFFFD94D));
        if ("night".equals(phase) && !dimOrb) {
            // Sabit bulan: lingkaran langit menimpa sebagian.
            c.drawCircle(orbX + orbR * 0.45f, orbY - orbR * 0.3f, orbR * 0.85f, paint(pal[0]));
        }

        // Awan mengikuti tutupan awan, bergeser antar pembaruan.
        int clouds = "fog".equals(mode) ? 7
                : Math.max("clear".equals(mode) ? 1 : 3, Math.round(d.cloudCover / 16f));
        Paint cloudPaint = paint("night".equals(phase) ? 0x99DCE8F5 : 0xCCFFFFFF);
        for (int i = 0; i < clouds; i++) {
            float cw = W * (0.16f + rnd(i * 3 + 2) * 0.16f);
            float cx = (float) (((rnd(i * 11 + 4) * 1.3 + (frame % 997) * 0.004 * (1 + d.wind / 18.0)) % 1.3 - 0.15) * W);
            float cy = groundY * (0.10f + rnd(i * 17 + 6) * 0.34f);
            float ch = Math.max(7f, H * 0.055f);
            c.drawOval(new RectF(cx, cy, cx + cw, cy + ch), cloudPaint);
            c.drawOval(new RectF(cx + cw * 0.22f, cy - ch * 0.55f, cx + cw * 0.72f, cy + ch * 0.6f), cloudPaint);
        }

        // Hujan miring searah angin / salju melayang / kabut berlapis.
        if ("rain".equals(mode) || "thunder".equals(mode)) {
            Paint rain = paint(0xB4C8E2F5);
            rain.setStrokeWidth(Math.max(1.6f, H * 0.008f));
            double slant = Math.max(-10, Math.min(10, d.wind / 3.0));
            for (int i = 0; i < 70; i++) {
                float rx = ((rnd(i * 19 + 3) + (frame % 89) * 0.011f) % 1f) * W;
                float ry = ((rnd(i * 23 + 8) + (frame % 61) * 0.017f) % 1f) * groundY;
                c.drawLine(rx, ry, (float) (rx - 4 - slant), ry + H * 0.09f, rain);
            }
            if ("thunder".equals(mode)) {
                Paint bolt = paint(0xFFFFE14D);
                Path b = new Path();
                float bx = W * 0.30f, by = groundY * 0.16f, bs = H * 0.16f;
                b.moveTo(bx, by); b.lineTo(bx - bs * 0.35f, by + bs);
                b.lineTo(bx + bs * 0.05f, by + bs); b.lineTo(bx - bs * 0.30f, by + bs * 1.9f);
                b.lineTo(bx + bs * 0.42f, by + bs * 0.82f); b.lineTo(bx + bs * 0.02f, by + bs * 0.82f);
                b.close();
                c.drawPath(b, bolt);
            }
        } else if ("snow".equals(mode)) {
            for (int i = 0; i < 80; i++) {
                float sx = ((rnd(i * 29 + 2) + (float) Math.sin(frame * 0.6 + i) * 0.008f) % 1f) * W;
                float sy = ((rnd(i * 31 + 7) + (frame % 97) * 0.009f) % 1f) * groundY;
                c.drawCircle(sx, sy, Math.max(1.8f, H * 0.011f) * (0.6f + rnd(i + 40)), paint(0xE6FFFFFF));
            }
        } else if ("fog".equals(mode)) {
            for (int i = 0; i < 5; i++) {
                float fy = groundY * (0.34f + i * 0.14f);
                float off = ((frame % 211) * 0.003f + rnd(i * 7)) % 1f;
                c.drawOval(new RectF(-W * 0.2f + off * W * 0.3f, fy, W * 0.75f + off * W * 0.3f,
                        fy + H * 0.10f), paint(0x66E8F0F2));
            }
        }

        // Tanah / area dock.
        c.drawRect(0, groundY, W, H, paint(pal[2]));
        if ("snow".equals(mode)) c.drawRect(0, groundY, W, groundY + H * 0.035f, paint(0xFFF4F8FC));
        Paint lane = paint(0x88F7C948);
        lane.setStrokeWidth(Math.max(2f, H * 0.012f));
        for (int i = 0; i < 9; i++) {
            float lx = W * (0.04f + i * 0.115f);
            c.drawLine(lx, H * 0.965f, lx + W * 0.055f, H * 0.965f, lane);
        }

        // Gedung cold storage di kiri (bukan strip: strip teks di kiri).
        if (!strip) {
            float bx = W * 0.015f, bw = W * 0.15f, bt = groundY - H * 0.34f;
            c.drawRoundRect(new RectF(bx, bt, bx + bw, groundY), 8, 8, paint(0xCC2C4A63));
            c.drawRect(bx + bw * 0.18f, bt + H * 0.10f, bx + bw * 0.82f, groundY, paint(0xDD16283A));
            Paint slat = paint(0x557FB3D5);
            slat.setStrokeWidth(2f);
            for (int i = 1; i < 5; i++) {
                float sy = bt + H * 0.10f + i * H * 0.048f;
                c.drawLine(bx + bw * 0.18f, sy, bx + bw * 0.82f, sy, slat);
            }
            Paint snowCap = paint(0xE6FFFFFF);
            if ("snow".equals(mode)) c.drawRoundRect(new RectF(bx - 3, bt - H * 0.018f, bx + bw + 3, bt + H * 0.018f), 6, 6, snowCap);
        }

        double frac = progressFraction(d.ritSelesai, d.ritTotal);
        boolean done = d.hasData && isDone(d.ritSelesai, d.ritTotal);

        // Jalur progres putus-putus forklift -> truk.
        float truckRearX = W * (float) truckRearFraction(d.kind);
        float forkCx = (float) (W * forkliftXFraction(d.ritSelesai, d.ritTotal, d.kind));
        Paint track = paint(0xAAFFFFFF);
        track.setStrokeWidth(Math.max(2f, H * 0.010f));
        float trackY = H * 0.925f;
        for (float x = W * (strip ? 0.56f : 0.14f); x < truckRearX; x += W * 0.035f) {
            c.drawLine(x, trackY, Math.min(truckRearX, x + W * 0.018f), trackY, track);
        }
        // Isi jalur sesuai progres.
        Paint trackFill = paint(0xFF34D399);
        trackFill.setStrokeWidth(Math.max(3f, H * 0.014f));
        float trackStart = W * (strip ? 0.56f : 0.14f);
        c.drawLine(trackStart, trackY,
                (float) (trackStart + (truckRearX - trackStart) * frac), trackY, trackFill);

        drawTruck(c, W, H, groundY, strip, done);
        drawForklift(c, W, H, groundY, forkCx, strip, done, frame);

        if (done) {
            // Penanda selesai: lingkaran centang + titik perayaan.
            float cx = W * (strip ? 0.885f : 0.76f), cy = H * (strip ? 0.30f : 0.24f);
            float r = Math.max(13f, H * (strip ? 0.17f : 0.085f));
            c.drawCircle(cx, cy, r, paint(0xFF10B981));
            Paint check = paint(0xFFFFFFFF);
            check.setStyle(Paint.Style.STROKE);
            check.setStrokeWidth(r * 0.22f);
            check.setStrokeCap(Paint.Cap.ROUND);
            Path p = new Path();
            p.moveTo(cx - r * 0.45f, cy);
            p.lineTo(cx - r * 0.12f, cy + r * 0.38f);
            p.lineTo(cx + r * 0.50f, cy - r * 0.42f);
            c.drawPath(p, check);
            int[] confetti = {0xFFF7C948, 0xFF38BDF8, 0xFF34D399, 0xFFF472B6};
            for (int i = 0; i < 22; i++) {
                float px = cx + (rnd(i * 3 + 90) - 0.5f) * r * 4.4f;
                float py = cy + (rnd(i * 5 + 91) - 0.5f) * r * 3.2f
                        + (float) Math.sin(frame * 0.9 + i) * 3f;
                c.drawCircle(px, py, Math.max(2f, r * 0.10f), paint(confetti[i % confetti.length]));
            }
        }

        // Scrim teks: atas untuk varian besar, kiri untuk strip/mini.
        Paint scrim = new Paint();
        if (strip) {
            scrim.setShader(new LinearGradient(0, 0, W * 0.66f, 0,
                    0xCC0A1E33, 0x000A1E33, Shader.TileMode.CLAMP));
            c.drawRect(0, 0, W * 0.66f, H, scrim);
        } else {
            scrim.setShader(new LinearGradient(0, 0, 0, H * 0.62f,
                    0xBF0A1E33, 0x000A1E33, Shader.TileMode.CLAMP));
            c.drawRect(0, 0, W, H * 0.62f, scrim);
        }
        return bmp;
    }

    private static void drawTruck(Canvas c, float W, float H, float groundY,
                                  boolean strip, boolean done) {
        float rearX = W * (float) truckRearFraction(strip ? KIND_STRIP : KIND_WIDE);
        float cabX = W * (float) truckRightFraction(strip ? KIND_STRIP : KIND_WIDE);
        float top = groundY - H * (strip ? 0.52f : 0.40f);
        float bedY = groundY - H * 0.10f;
        // Bak/box trailer, pintu belakang terbuka menghadap forklift.
        c.drawRoundRect(new RectF(rearX, top, W * (strip ? 0.915f : 0.885f), bedY),
                7, 7, paint(0xFFF1F5F9));
        c.drawRect(rearX, top, rearX + W * 0.012f, bedY, paint(0xFF94A3B8));
        // Interior bak gelap di sisi belakang.
        c.drawRect(rearX + W * 0.012f, top + H * 0.03f, rearX + W * 0.045f, bedY,
                paint(0xFF334155));
        // Garis panel + logo dingin sederhana.
        Paint panel = paint(0xFFCBD5E1);
        panel.setStrokeWidth(2f);
        for (int i = 1; i < 4; i++) {
            float px = rearX + (W * (strip ? 0.915f : 0.885f) - rearX) * i / 4f;
            c.drawLine(px, top + 4, px, bedY - 4, panel);
        }
        c.drawCircle(rearX + W * 0.075f, top + H * 0.11f, Math.max(6f, H * 0.035f), paint(0xFF38BDF8));
        // Palet sudah masuk bak saat selesai.
        if (done) drawPallet(c, rearX + W * 0.016f, bedY, W * 0.055f, H * 0.16f);
        // Kabin.
        float cabL = W * (strip ? 0.915f : 0.885f);
        Path cab = new Path();
        cab.moveTo(cabL, bedY);
        cab.lineTo(cabL, top + H * 0.14f);
        cab.lineTo(cabL + (cabX - cabL) * 0.45f, top + H * 0.14f);
        cab.lineTo(cabX, bedY - H * 0.13f);
        cab.lineTo(cabX, bedY);
        cab.close();
        c.drawPath(cab, paint(0xFF0EA5E9));
        c.drawRect(cabL + 3, top + H * 0.17f, cabL + (cabX - cabL) * 0.42f, top + H * 0.27f,
                paint(0xFFBAE6FD));
        // Sasis + roda.
        c.drawRect(rearX, bedY, cabX, bedY + H * 0.035f, paint(0xFF1E293B));
        float wheelR = Math.max(8f, H * (strip ? 0.085f : 0.055f));
        drawWheel(c, rearX + W * 0.055f, groundY + wheelR * 0.35f, wheelR, 0);
        drawWheel(c, cabL + (cabX - cabL) * 0.55f, groundY + wheelR * 0.35f, wheelR, 0);
    }

    private static void drawPallet(Canvas c, float x, float baseY, float w, float h) {
        // Kotak muatan di atas palet kayu.
        c.drawRoundRect(new RectF(x, baseY - h, x + w, baseY - h * 0.18f), 4, 4, paint(0xFFF59E0B));
        c.drawRect(x + w * 0.44f, baseY - h, x + w * 0.56f, baseY - h * 0.18f, paint(0xFFD97706));
        c.drawRect(x, baseY - h * 0.62f, x + w, baseY - h * 0.52f, paint(0xFFD97706));
        // Palet.
        c.drawRect(x - w * 0.04f, baseY - h * 0.16f, x + w * 1.04f, baseY - h * 0.07f, paint(0xFF92400E));
        c.drawRect(x, baseY - h * 0.07f, x + w * 0.16f, baseY, paint(0xFF78350F));
        c.drawRect(x + w * 0.42f, baseY - h * 0.07f, x + w * 0.58f, baseY, paint(0xFF78350F));
        c.drawRect(x + w * 0.84f, baseY - h * 0.07f, x + w, baseY, paint(0xFF78350F));
    }

    private static void drawWheel(Canvas c, float cx, float cy, float r, long frame) {
        c.drawCircle(cx, cy, r, paint(0xFF111827));
        c.drawCircle(cx, cy, r * 0.48f, paint(0xFF9CA3AF));
        Paint spoke = paint(0xFF374151);
        spoke.setStrokeWidth(Math.max(2f, r * 0.16f));
        double a = frame * 0.9;
        for (int i = 0; i < 3; i++) {
            double ang = a + i * Math.PI * 2 / 3;
            c.drawLine(cx, cy, cx + (float) Math.cos(ang) * r * 0.44f,
                    cy + (float) Math.sin(ang) * r * 0.44f, spoke);
        }
    }

    private static void drawForklift(Canvas c, float W, float H, float groundY,
                                     float cx, boolean strip, boolean done, long frame) {
        float u = (float) (W * forkliftUnitFraction(W / Math.max(1f, H),
                strip ? KIND_STRIP : KIND_WIDE)); // satuan forklift, dibatasi lebar
        float bodyW = u * 1.55f;
        float wheelR = u * 0.30f;
        float baseY = groundY + wheelR * 0.45f;
        float bob = (float) Math.sin(frame * 1.4) * H * 0.006f;
        float bodyTop = baseY - u * 0.95f + bob;
        float left = cx - bodyW * 0.55f;
        int yellow = 0xFFF7C948, dark = 0xFF1F2937;

        // Tiang mast di sisi kanan (menghadap truk).
        float mastX = cx + bodyW * 0.42f;
        c.drawRect(mastX, baseY - u * 1.85f + bob, mastX + u * 0.13f, baseY - u * 0.1f, paint(dark));
        c.drawRect(mastX + u * 0.20f, baseY - u * 1.85f + bob, mastX + u * 0.30f, baseY - u * 0.1f, paint(0xFF4B5563));
        // Garpu naik-turun antar pembaruan.
        float lift = done ? u * 0.10f
                : u * (0.28f + 0.16f * (0.5f + 0.5f * (float) Math.sin(frame * 1.1)));
        float forkY = baseY - lift;
        Paint fork = paint(0xFF6B7280);
        c.drawRect(mastX, forkY, mastX + u * 1.05f, forkY + u * 0.09f, fork);
        // Palet di garpu (kecuali selesai: sudah di bak truk).
        if (!done) drawPallet(c, mastX + u * 0.16f, forkY, u * 0.82f, u * 0.72f);

        // Bodi + pemberat belakang.
        c.drawRoundRect(new RectF(left, bodyTop, cx + bodyW * 0.45f, baseY - u * 0.28f),
                u * 0.18f, u * 0.18f, paint(yellow));
        c.drawRoundRect(new RectF(left - u * 0.16f, bodyTop + u * 0.10f, left + u * 0.22f, baseY - u * 0.30f),
                u * 0.16f, u * 0.16f, paint(0xFFEAB308));
        // Sangkar pelindung operator.
        Paint cage = paint(dark);
        cage.setStyle(Paint.Style.STROKE);
        cage.setStrokeWidth(Math.max(3f, u * 0.09f));
        Path guard = new Path();
        guard.moveTo(left + u * 0.10f, bodyTop);
        guard.lineTo(left + u * 0.10f, baseY - u * 1.78f + bob);
        guard.lineTo(cx + bodyW * 0.38f, baseY - u * 1.78f + bob);
        guard.lineTo(cx + bodyW * 0.38f, bodyTop);
        c.drawPath(guard, cage);
        // Operator sederhana + setir.
        float headR = u * 0.20f;
        c.drawCircle(cx - u * 0.05f, baseY - u * 1.42f + bob, headR, paint(0xFFF2C49B));
        c.drawArc(new RectF(cx - u * 0.05f - headR, baseY - u * 1.42f - headR + bob,
                cx - u * 0.05f + headR, baseY - u * 1.42f + headR + bob),
                180, 180, true, paint(0xFFFFFFFF)); // helm putih
        c.drawRoundRect(new RectF(cx - u * 0.34f, baseY - u * 1.24f + bob,
                cx + u * 0.16f, bodyTop + u * 0.06f), u * 0.14f, u * 0.14f, paint(0xFF2563EB));
        // Lampu beacon berkedip antar frame.
        if (frame % 2 == 0) {
            c.drawCircle(left + u * 0.10f, baseY - u * 1.90f + bob, u * 0.11f, paint(0xFFFF7A1A));
        }
        // Roda.
        drawWheel(c, left + u * 0.28f, baseY, wheelR * 0.82f, frame);
        drawWheel(c, cx + bodyW * 0.30f, baseY, wheelR, frame);
    }
}
