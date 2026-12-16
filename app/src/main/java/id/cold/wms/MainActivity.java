package id.cold.wms;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentValues;
import android.content.Context;
import android.content.DialogInterface;
import android.content.SharedPreferences;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Message;
import android.os.PowerManager;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

/**
 * Japan Winter Field Guide — offline WebView wrapper around assets/index.html.
 * All app data stays on-device (WebView localStorage).
 */
public class MainActivity extends Activity {
    private static final int REQ_FILE_CHOOSER = 1001;
    private static final int REQ_WRITE_STORAGE = 1002;
    private static final int REQ_NOTIFICATION = 1003;
    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;
    private String pendingFileName;
    private String pendingMime;
    private byte[] pendingBytes;
    private String pendingOpenTab;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#0F172A"));
        setContentView(webView);
        enterFullscreen();

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setAllowFileAccessFromFileURLs(true);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setSupportZoom(true);
        settings.setBuiltInZoomControls(true);
        settings.setDisplayZoomControls(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(true);
        settings.setSupportMultipleWindows(true);
        settings.setUserAgentString(settings.getUserAgentString() + " ColdWmsApp/1.0");

        webView.addJavascriptInterface(new Bridge(), "AndroidBridge");

        if (getIntent() != null) pendingOpenTab = getIntent().getStringExtra("openTab");
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                applyPendingOpenTab();
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return handleUrl(request.getUrl());
            }

            @SuppressWarnings("deprecation")
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return handleUrl(Uri.parse(url));
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                             FileChooserParams params) {
                if (filePathCallback != null) filePathCallback.onReceiveValue(null);
                filePathCallback = callback;
                Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("image/*");
                try {
                    startActivityForResult(Intent.createChooser(intent, "Pilih foto voucher"),
                            REQ_FILE_CHOOSER);
                } catch (ActivityNotFoundException e) {
                    filePathCallback = null;
                    toast("Tidak ada aplikasi galeri/file di perangkat ini");
                    return false;
                }
                return true;
            }

            @Override
            public boolean onCreateWindow(WebView view, boolean isDialog,
                                          boolean isUserGesture, Message resultMsg) {
                // target="_blank" links (Google Maps, Navitime, ...) open in the
                // user's real browser / maps app instead of a blank WebView window.
                WebView.HitTestResult hit = view.getHitTestResult();
                String url = hit != null ? hit.getExtra() : null;
                if (url != null) {
                    openExternal(url);
                    return false;
                }
                WebView transport = new WebView(MainActivity.this);
                transport.setWebViewClient(new WebViewClient() {
                    @Override
                    public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                        openExternal(req.getUrl().toString());
                        return true;
                    }
                });
                WebView.WebViewTransport t = (WebView.WebViewTransport) resultMsg.obj;
                t.setWebView(transport);
                resultMsg.sendToTarget();
                return true;
            }
        });

        applyBarColors(false);
        warnIfOffline();
        maybeShowPermissionGuide();
        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl("file:///android_asset/index.html");
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (intent != null) pendingOpenTab = intent.getStringExtra("openTab");
        applyPendingOpenTab();
    }

    /** Ketuk widget membuka aplikasi langsung ke tab Dispatch. */
    private void applyPendingOpenTab() {
        if (webView == null || pendingOpenTab == null) return;
        String tab = pendingOpenTab.replaceAll("[^a-z]", "");
        pendingOpenTab = null;
        if (!tab.isEmpty()) {
            webView.evaluateJavascript(
                    "window.WMS && WMS.switchTab && WMS.switchTab('" + tab + "')", null);
        }
    }

    private void enterFullscreen() {
        try {
        Window window = getWindow();
        window.addFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams lp = window.getAttributes();
            lp.layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            window.setAttributes(lp);
        }
        if (Build.VERSION.SDK_INT >= 30) {
            window.setDecorFitsSystemWindows(false);
            WindowInsetsController controller = window.getInsetsController();
            if (controller != null) {
                controller.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                controller.setSystemBarsBehavior(
                        WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        }
        View decor = window.getDecorView();
        decor.setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
        } catch (Exception ignored) {}
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) enterFullscreen();
    }

    private boolean handleUrl(Uri uri) {
        if (uri == null) return false;
        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase();
        if ("file".equals(scheme) || "data".equals(scheme) || "blob".equals(scheme)
                || "about".equals(scheme)) {
            return false; // app itself
        }
        openExternal(uri.toString());
        return true;
    }

    /** Buka S.browser_fallback_url dari intent URL (mis. halaman Play
     *  Store CamScanner), seperti Chrome. True bila berhasil dibuka. */
    private boolean openBrowserFallback(Intent intent) {
        String fallback = null;
        try {
            if (intent != null) {
                fallback = intent.getStringExtra("browser_fallback_url");
            }
        } catch (Exception ignored) {}
        if (fallback != null && (fallback.startsWith("https://")
                || fallback.startsWith("http://"))) {
            try {
                Intent fb = new Intent(Intent.ACTION_VIEW, Uri.parse(fallback));
                fb.addCategory(Intent.CATEGORY_BROWSABLE);
                startActivity(fb);
                return true;
            } catch (Exception ignored) {}
        }
        return false;
    }

    private void openExternal(final String url) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                Intent intent = null;
                try {
                    if (url.startsWith("intent:")) {
                        intent = Intent.parseUri(url, Intent.URI_INTENT_SCHEME);
                    } else {
                        intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                    }
                    String pkg = intent.getPackage();
                    boolean launcherShortcut = pkg != null && !pkg.isEmpty()
                            && (intent.getAction() == null
                                || Intent.ACTION_MAIN.equals(intent.getAction()));
                    if (launcherShortcut) {
                        // Pintasan membuka aplikasi (mis. CamScanner):
                        // intent implisit MAIN/LAUNCHER berpaket terbukti
                        // gagal resolve di lapangan walau aplikasinya
                        // terpasang, sehingga fallback Play Store yang
                        // jalan. Cara paling andal: minta launch intent
                        // resmi paket itu ke PackageManager (komponen
                        // eksplisit), lalu jalankan langsung. Paketnya
                        // dideklarasikan di <queries> AndroidManifest
                        // agar terlihat (package visibility Android 11+);
                        // tanpa itu getLaunchIntentForPackage bisa null
                        // walau aplikasinya terpasang.
                        Intent launch = null;
                        try {
                            launch = getPackageManager()
                                    .getLaunchIntentForPackage(pkg);
                        } catch (Exception ignored) {}
                        if (launch != null) {
                            try {
                                startActivity(launch);
                                return;
                            } catch (Exception ignored) {
                                // Lanjut ke intent asli / fallback di bawah.
                            }
                        }
                        // Launch intent null berarti paket tidak terpasang,
                        // tidak terlihat, atau tidak punya aktivitas
                        // launcher: hormati browser_fallback_url
                        // (Play Store). Bila tidak ada fallback, coba
                        // intent aslinya sekali sebagai usaha terakhir.
                        if (openBrowserFallback(intent)) return;
                        try {
                            startActivity(intent);
                        } catch (Exception e) {
                            toast("Tidak bisa membuka tautan: " + url);
                        }
                        return;
                    }
                    // BROWSABLE hanya untuk tautan web; menambahkannya ke
                    // intent MAIN/LAUNCHER bisa membuat resolusi gagal
                    // walau aplikasinya terpasang.
                    if (!Intent.ACTION_MAIN.equals(intent.getAction())) {
                        intent.addCategory(Intent.CATEGORY_BROWSABLE);
                    }
                    startActivity(intent);
                } catch (Exception e) {
                    // Paket tujuan tidak terpasang: hormati
                    // S.browser_fallback_url dari intent URL, seperti Chrome.
                    if (!openBrowserFallback(intent)) {
                        toast("Tidak bisa membuka tautan: " + url);
                    }
                }
            }
        });
    }

    private void applyBarColors(boolean dark) {
        Window window = getWindow();
        int bg = Color.parseColor(dark ? "#121210" : "#F3EFE6");
        window.setStatusBarColor(bg);
        window.setNavigationBarColor(bg);
        View decor = window.getDecorView();
        int flags = decor.getSystemUiVisibility();
        if (dark) {
            flags &= ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            flags &= ~View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        } else {
            flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        }
        decor.setSystemUiVisibility(flags);
        enterFullscreen();
        if (webView != null) webView.setBackgroundColor(bg);
    }

    private void toast(final String msg) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                Toast.makeText(MainActivity.this, msg, Toast.LENGTH_LONG).show();
            }
        });
    }

    /** Save an exported file (backup JSON / calendar .ics) into Downloads. */
    private void saveToDownloads(String name, String mime, byte[] bytes) {
        String safeName = name.replaceAll("[^A-Za-z0-9._-]", "_");
        if (safeName.isEmpty()) safeName = "japan-winter-export";
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentValues values = new ContentValues();
                values.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
                values.put(MediaStore.Downloads.MIME_TYPE, mime);
                values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                values.put(MediaStore.Downloads.IS_PENDING, 1);
                Uri uri = getContentResolver().insert(
                        MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                if (uri == null) throw new IllegalStateException("MediaStore insert gagal");
                OutputStream out = getContentResolver().openOutputStream(uri);
                if (out == null) throw new IllegalStateException("OutputStream kosong");
                out.write(bytes);
                out.close();
                values.clear();
                values.put(MediaStore.Downloads.IS_PENDING, 0);
                getContentResolver().update(uri, values, null, null);
            } else {
                if (checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE)
                        != PackageManager.PERMISSION_GRANTED) {
                    pendingFileName = safeName;
                    pendingMime = mime;
                    pendingBytes = bytes;
                    requestPermissions(
                            new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE},
                            REQ_WRITE_STORAGE);
                    return;
                }
                File dir = Environment.getExternalStoragePublicDirectory(
                        Environment.DIRECTORY_DOWNLOADS);
                if (!dir.exists()) dir.mkdirs();
                File file = new File(dir, safeName);
                FileOutputStream out = new FileOutputStream(file);
                out.write(bytes);
                out.close();
            }
            toast("Tersimpan di folder Download: " + safeName);
        } catch (Exception e) {
            toast("Gagal menyimpan file: " + e.getMessage());
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions,
                                           int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_WRITE_STORAGE && pendingBytes != null) {
            if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
                saveToDownloads(pendingFileName, pendingMime, pendingBytes);
            } else {
                toast("Izin penyimpanan ditolak; file tidak disimpan");
            }
            pendingFileName = null;
            pendingMime = null;
            pendingBytes = null;
        }
        if (requestCode == REQ_NOTIFICATION) {
            boolean granted = grantResults.length > 0
                    && grantResults[0] == PackageManager.PERMISSION_GRANTED;
            toast(granted
                    ? "Notifikasi status sisa truk diizinkan"
                    : "Notifikasi ditolak; status truk tetap ada di widget");
            if (granted) {
                // Langsung tampilkan status terakhir tanpa menunggu
                // perubahan data berikutnya.
                getSharedPreferences(ColdWmsWidgetStore.PREFS, MODE_PRIVATE)
                        .edit().remove("notif_sig").apply();
                ColdWmsWidgetStore.maybeNotifyTruckStatus(this);
            }
        }
    }

    /** ACCESS_NETWORK_STATE v4.22: benar dipakai untuk tahu koneksi
     *  sebelum fitur online (Gemini baca foto laporan). */
    boolean isOnline() {
        try {
            ConnectivityManager cm = (ConnectivityManager)
                    getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return true;
            Network network = cm.getActiveNetwork();
            if (network == null) return false;
            NetworkCapabilities caps = cm.getNetworkCapabilities(network);
            return caps != null && caps.hasCapability(
                    NetworkCapabilities.NET_CAPABILITY_INTERNET);
        } catch (Exception e) {
            return true;
        }
    }

    private void warnIfOffline() {
        if (!isOnline()) {
            toast("Sedang offline: data lokal tetap bisa dipakai, "
                    + "Gemini baca foto butuh internet");
        }
    }

    private boolean notificationOk() {
        if (Build.VERSION.SDK_INT < 33) return true;
        return checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                == PackageManager.PERMISSION_GRANTED;
    }

    /**
     * Panduan izin optimal v4.22: hanya izin yang perlu tindakan
     * pengguna dan benar dipakai fitur — baterai (tik widget 15 menit
     * tidak ditunda HP, terutama vivo) dan notifikasi (status sisa
     * truk/ETA). Izin normal (internet, cek jaringan, hidup sesudah
     * restart) otomatis dari sistem. Tanpa CAMERA/lokasi/alarm exact
     * karena tidak dipakai. "Nanti" menunda 7 hari.
     */
    private void maybeShowPermissionGuide() {
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        boolean batteryOk = pm == null
                || pm.isIgnoringBatteryOptimizations(getPackageName());
        boolean notifOk = notificationOk();
        if (batteryOk && notifOk) return;
        final SharedPreferences prefs =
                getSharedPreferences("permission_guide", Context.MODE_PRIVATE);
        if (System.currentTimeMillis() < prefs.getLong("snoozeUntil", 0L)) return;
        StringBuilder msg = new StringBuilder(
                "Agar Cold WMS bekerja optimal, izin berikut belum beres:\n");
        int n = 0;
        if (!batteryOk) msg.append("\n").append(++n)
                .append(". Baterai: pilih \"Tidak dibatasi\" / izinkan latar "
                        + "belakang, agar widget sisa truk tidak ditunda HP.");
        if (!notifOk) msg.append("\n").append(++n)
                .append(". Notifikasi: izinkan, agar status sisa truk dan "
                        + "estimasi truk berikutnya muncul sebagai notifikasi.");
        msg.append("\n\nIzin lain (internet, cek jaringan, hidup sesudah "
                + "restart) otomatis dari sistem.");
        java.util.List<String[]> actions = new java.util.ArrayList<String[]>();
        if (!batteryOk) actions.add(new String[]{"Buka pengaturan baterai", "battery"});
        if (!notifOk) actions.add(new String[]{"Izinkan notifikasi", "notif"});
        AlertDialog.Builder b = new AlertDialog.Builder(this)
                .setTitle("Izin agar optimal")
                .setMessage(msg.toString())
                .setNegativeButton("Nanti", new DialogInterface.OnClickListener() {
                    @Override public void onClick(DialogInterface d, int w) {
                        prefs.edit().putLong("snoozeUntil",
                                System.currentTimeMillis() + 7L * 24 * 3600_000L).apply();
                    }
                });
        if (actions.size() > 0) {
            final String kind = actions.get(0)[1];
            b.setPositiveButton(actions.get(0)[0], new DialogInterface.OnClickListener() {
                @Override public void onClick(DialogInterface d, int w) {
                    openPermissionAction(kind);
                }
            });
        }
        if (actions.size() > 1) {
            final String kind = actions.get(1)[1];
            b.setNeutralButton(actions.get(1)[0], new DialogInterface.OnClickListener() {
                @Override public void onClick(DialogInterface d, int w) {
                    openPermissionAction(kind);
                }
            });
        }
        new android.os.Handler(android.os.Looper.getMainLooper())
                .postDelayed(new Runnable() {
                    @Override public void run() { if (!isFinishing()) b.show(); }
                }, 2500);
    }

    private void openPermissionAction(String kind) {
        try {
            if ("battery".equals(kind)) {
                try {
                    startActivity(new Intent(
                            Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                            Uri.parse("package:" + getPackageName())));
                } catch (Exception ignored) {
                    startActivity(new Intent(
                            Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS));
                }
            } else if ("notif".equals(kind)) {
                SharedPreferences prefs = getSharedPreferences(
                        "permission_guide", Context.MODE_PRIVATE);
                if (Build.VERSION.SDK_INT >= 33 && !notificationOk()
                        && prefs.getBoolean("notifAsked", false)
                        && !shouldShowRequestPermissionRationale(
                                Manifest.permission.POST_NOTIFICATIONS)) {
                    // Sudah pernah diminta & ditolak permanen: ke pengaturan.
                    Intent i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                    i.putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
                    startActivity(i);
                } else if (Build.VERSION.SDK_INT >= 33) {
                    prefs.edit().putBoolean("notifAsked", true).apply();
                    requestPermissions(
                            new String[]{Manifest.permission.POST_NOTIFICATIONS},
                            REQ_NOTIFICATION);
                }
            }
        } catch (Exception ignored) {}
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_FILE_CHOOSER && filePathCallback != null) {
            Uri[] results = null;
            if (resultCode == RESULT_OK && data != null && data.getData() != null) {
                results = new Uri[]{data.getData()};
            }
            filePathCallback.onReceiveValue(results);
            filePathCallback = null;
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) webView.saveState(outState);
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (webView == null) {
            super.onBackPressed();
            return;
        }
        webView.evaluateJavascript(
                "(window.__androidBack && window.__androidBack()) ? 'handled' : 'exit'",
                new ValueCallback<String>() {
                    @Override
                    public void onReceiveValue(String value) {
                        if (value == null || !value.contains("handled")) {
                            finish();
                        }
                    }
                });
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    /** JavaScript bridge used by index.html when running inside the APK. */
    public class Bridge {
        @JavascriptInterface
        public void copyText(String text) {
            final String value = text == null ? "" : text;
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    ClipboardManager cm = (ClipboardManager)
                            getSystemService(Context.CLIPBOARD_SERVICE);
                    if (cm != null) {
                        cm.setPrimaryClip(ClipData.newPlainText("Japan Winter Guide", value));
                    }
                }
            });
        }

        @JavascriptInterface
        public void openExternal(String url) {
            if (url != null) MainActivity.this.openExternal(url);
        }

        /** Buka aplikasi lain langsung dari paketnya (mis. CamScanner).
         *  True bila terpasang dan berhasil dibuka; false bila tidak
         *  terpasang, agar JS memakai fallback Play Store. Paket tujuan
         *  harus dideklarasikan di <queries> AndroidManifest. */
        @JavascriptInterface
        public boolean openAppPackage(String pkg) {
            if (pkg == null || pkg.isEmpty()) return false;
            try {
                Intent launch = getPackageManager()
                        .getLaunchIntentForPackage(pkg);
                if (launch == null) return false;
                launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(launch);
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public void saveFile(String name, String mime, String base64) {
            try {
                byte[] bytes = Base64.decode(base64 == null ? "" : base64, Base64.DEFAULT);
                saveToDownloads(name == null ? "export" : name,
                        mime == null ? "application/octet-stream" : mime, bytes);
            } catch (Exception e) {
                toast("Gagal menyimpan file: " + e.getMessage());
            }
        }

        /** Payload JSON semua varian App Widget native: disimpan ke
         *  SharedPreferences lalu semua widget diperbarui. */
        @JavascriptInterface
        public void updateWidgetData(String json) {
            ColdWmsWidgetStore.saveJsonAndUpdate(MainActivity.this, json);
        }

        /** Kompatibilitas payload lama. */
        @JavascriptInterface
        public void updateWidgetData(int sisaFisik, int antreanRit,
                                     int ritSelesai, int ritTotal,
                                     String tanggal, String diperbarui) {
            ColdWmsWidgetStore.saveAndUpdate(MainActivity.this, sisaFisik,
                    antreanRit, ritSelesai, ritTotal, tanggal, diperbarui);
        }

        /** Cek koneksi native (ACCESS_NETWORK_STATE) untuk fitur online. */
        @JavascriptInterface
        public boolean isOnline() {
            return MainActivity.this.isOnline();
        }

        @JavascriptInterface
        public void setDarkMode(final boolean dark) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    applyBarColors(dark);
                }
            });
        }
    }
}
