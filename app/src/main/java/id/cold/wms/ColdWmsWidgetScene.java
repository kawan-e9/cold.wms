package id.cold.wms;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Shader;

/** Background bitmap native App Widget Cold WMS v4.16.
 *
 *  Glass OriginOS kaca buram murni statis, khusus widget:
 *  gradasi biru-abu translusen lembut, lapisan frost, sheen diagonal
 *  sangat halus, highlight tepi, sudut membulat besar, dan bayangan
 *  dalam tipis. Tidak ada adegan latar dinamis dan tidak ada gambar
 *  kendaraan. Satu-satunya unsur yang berubah adalah garis progres
 *  rit tipis di tepi bawah: 0/10 kosong, 5/10 separuh, 10/10 penuh.
 *  Teks 상차 완료 · Selesai ditampilkan layout widget. */
public final class ColdWmsWidgetScene {

    public static final int KIND_STRIP = 0;    // 4x1 memanjang
    public static final int KIND_MINI = 1;     // 2x1 ringkas
    public static final int KIND_COMPACT = 2;  // 2x2
    public static final int KIND_WIDE = 3;     // 4x2 berikutnya
    public static final int KIND_LIST = 4;     // 4x3 antrean
    public static final int KIND_STOCK = 5;    // 4x2 stok & progres

    /** Palet kaca buram statis yang selalu gelap agar teks kontras. */
    public static final int GLASS_TOP = 0xFF142638;
    public static final int GLASS_MID = 0xFF23445C;
    public static final int GLASS_BOTTOM = 0xFF10202F;

    /** Data background; hanya progres rit dan jenis varian. */
    public static final class Data {
        public boolean hasData;
        public int ritSelesai;
        public int ritTotal;
        public int kind = KIND_WIDE;
    }

    private ColdWmsWidgetScene() {}

    // ---------- logika murni (diuji di JVM tanpa Android) ----------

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

    /** Geometri garis progres sebagai fraksi lebar widget. */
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

    /** Luminansi relatif kasar 0..1 untuk uji kontras palet gelap. */
    public static double luminance(int argb) {
        double r = ((argb >> 16) & 0xFF) / 255.0;
        double g = ((argb >> 8) & 0xFF) / 255.0;
        double b = (argb & 0xFF) / 255.0;
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }

    /** Radius sudut kaca OriginOS: membulat besar, proporsional. */
    public static double glassRadiusFraction() {
        return 0.16;
    }

    // ---------- gambar bitmap statis ----------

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

        Path clip = new Path();
        float radius = (float) Math.min(H * glassRadiusFraction() * 1.6,
                W * glassRadiusFraction());
        radius = Math.max(radius, Math.min(H, W) * 0.14f);
        clip.addRoundRect(new RectF(0, 0, W, H), radius, radius, Path.Direction.CW);
        c.clipPath(clip);

        // Isi kaca buram statis: satu gradasi diagonal lembut.
        Paint bg = new Paint();
        bg.setShader(new LinearGradient(0, 0, W * 0.35f, H,
                new int[]{GLASS_TOP, GLASS_MID, GLASS_BOTTOM},
                new float[]{0f, 0.58f, 1f}, Shader.TileMode.CLAMP));
        c.drawRect(0, 0, W, H, bg);

        drawFrostedGlass(c, W, H);
        drawProgressLine(c, W, H, d);
        drawEdgeHighlight(c, W, H, radius);
        return bmp;
    }

    /** Lapisan kaca buram OriginOS: frost translusen dari atas, sheen
     *  diagonal bertepi lembut, bayangan dalam bawah, scrim kontras
     *  tipis di sisi teks. Semua statis dan sangat samar. */
    private static void drawFrostedGlass(Canvas c, float W, float H) {
        Paint frost = new Paint();
        frost.setShader(new LinearGradient(0, 0, 0, H,
                new int[]{0x33FFFFFF, 0x12FFFFFF, 0x08FFFFFF, 0x1AFFFFFF},
                new float[]{0f, 0.34f, 0.72f, 1f}, Shader.TileMode.CLAMP));
        c.drawRect(0, 0, W, H, frost);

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

        Paint innerBottom = new Paint();
        innerBottom.setShader(new LinearGradient(0, H * 0.72f, 0, H,
                0x00000000, 0x30040B14, Shader.TileMode.CLAMP));
        c.drawRect(0, H * 0.72f, W, H, innerBottom);
        Paint innerTop = new Paint();
        innerTop.setShader(new LinearGradient(0, 0, 0, H * 0.20f,
                0x2EFFFFFF, 0x00FFFFFF, Shader.TileMode.CLAMP));
        c.drawRect(0, 0, W, H * 0.20f, innerTop);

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
