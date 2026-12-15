package id.cold.wms;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Shader;

/** Background bitmap native App Widget Cold WMS v4.17.
 *
 *  Tekstur widget disamakan dengan aplikasi dalamnya (kartu iOS
 *  .lg-card-tint): permukaan putih ke biru sangat muda, datar
 *  bersih, border slate lembut, sudut membulat 24dp, teks slate
 *  gelap dan aksen biru/teal aplikasi. Tanpa efek cahaya, tanpa
 *  adegan latar dinamis, dan tanpa gambar kendaraan. Satu-satunya
 *  unsur yang berubah adalah garis progres rit tipis di tepi
 *  bawah: 0/10 kosong, 5/10 separuh, 10/10 penuh.
 *  Teks 상차 완료 · Selesai ditampilkan layout widget. */
public final class ColdWmsWidgetScene {

    public static final int KIND_STRIP = 0;    // 4x1 memanjang
    public static final int KIND_MINI = 1;     // 2x1 ringkas
    public static final int KIND_COMPACT = 2;  // 2x2
    public static final int KIND_WIDE = 3;     // 4x2 berikutnya
    public static final int KIND_LIST = 4;     // 4x3 antrean
    public static final int KIND_STOCK = 5;    // 4x2 stok & progres

    /** Palet kartu aplikasi dalam: putih kebiruan terang, border
     *  slate lembut, aksen biru aplikasi, selesai emerald. */
    public static final int CARD_TOP = 0xFFFFFFFF;
    public static final int CARD_MID = 0xFFF4F8FC;
    public static final int CARD_BOTTOM = 0xFFEAF3FA;
    public static final int CARD_BORDER = 0xFFD9E5EF;
    public static final int CARD_ACCENT = 0xFF0284C7;
    public static final int CARD_DONE = 0xFF059669;
    public static final int CARD_TRACK = 0xFFDCE7F0;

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

    /** Luminansi relatif kasar 0..1 untuk uji kontras palet kartu. */
    public static double luminance(int argb) {
        double r = ((argb >> 16) & 0xFF) / 255.0;
        double g = ((argb >> 8) & 0xFF) / 255.0;
        double b = (argb & 0xFF) / 255.0;
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }

    /** Radius sudut kartu aplikasi (24dp), proporsional bitmap. */
    public static double cardRadiusFraction() {
        return 0.13;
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
        float radius = (float) Math.min(H * cardRadiusFraction() * 1.6,
                W * cardRadiusFraction());
        radius = Math.max(radius, Math.min(H, W) * 0.12f);
        clip.addRoundRect(new RectF(0, 0, W, H), radius, radius, Path.Direction.CW);
        c.clipPath(clip);

        drawCardSurface(c, W, H, radius);
        drawProgressLine(c, W, H, d);
        return bmp;
    }

    /** Permukaan kartu aplikasi dalam: gradasi putih ke biru sangat
     *  muda yang datar dan bersih, border slate lembut satu warna.
     *  Tanpa lapisan cahaya apa pun. */
    private static void drawCardSurface(Canvas c, float W, float H, float radius) {
        Paint bg = new Paint();
        bg.setShader(new LinearGradient(0, 0, W, H,
                new int[]{CARD_TOP, CARD_MID, CARD_BOTTOM},
                new float[]{0f, 0.58f, 1f}, Shader.TileMode.CLAMP));
        c.drawRect(0, 0, W, H, bg);

        float inset = Math.max(0.75f, Math.min(W, H) * 0.004f);
        Paint border = new Paint(Paint.ANTI_ALIAS_FLAG);
        border.setStyle(Paint.Style.STROKE);
        border.setColor(CARD_BORDER);
        border.setStrokeWidth(Math.max(1f, Math.min(W, H) * 0.006f));
        c.drawRoundRect(new RectF(inset, inset, W - inset, H - inset),
                radius - inset, radius - inset, border);
    }

    /** Satu garis tipis: rel slate muda, isi aksen biru aplikasi
     *  (emerald saat selesai), titik ujung sewarna isi. */
    private static void drawProgressLine(Canvas c, float W, float H, Data d) {
        float startX = (float) (W * progressLineStartFraction(d.kind));
        float endX = (float) (W * progressLineEndFraction(d.kind));
        float fillX = (float) (W * progressLineFillEndFraction(
                d.ritSelesai, d.ritTotal, d.kind));
        float y = (float) (H * progressLineYFraction(d.kind));
        boolean done = d.hasData && isDone(d.ritSelesai, d.ritTotal);
        float stroke = Math.max(1.8f, Math.min(3.2f, H * 0.020f));

        Paint track = paint(CARD_TRACK);
        track.setStrokeWidth(stroke);
        track.setStrokeCap(Paint.Cap.ROUND);
        c.drawLine(startX, y, endX, y, track);

        if (d.hasData && fillX > startX) {
            Paint fill = paint(done ? CARD_DONE : CARD_ACCENT);
            fill.setStrokeWidth(stroke);
            fill.setStrokeCap(Paint.Cap.ROUND);
            c.drawLine(startX, y, fillX, y, fill);
            c.drawCircle(fillX, y, stroke * 1.0f,
                    paint(done ? CARD_DONE : CARD_ACCENT));
        } else {
            c.drawCircle(startX, y, stroke * 0.85f, paint(CARD_TRACK));
        }
    }
}
