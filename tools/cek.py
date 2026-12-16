#!/usr/bin/env python3
"""Gerbang pra-push Cold WMS (Python murni, hanya stdlib).

Jalankan sebelum push / build APK:

    python3 tools/cek.py

Pemeriksaan:
  1. Berkas inti ada (index.html, style.css, app.js, sky.js, sw.js,
     manifest.json) dan index.html memuatnya dengan urutan yang benar.
  2. Sintaks JavaScript app.js, sky.js, sw.js lewat `node --check`
     (dilewati dengan catatan bila node tidak ada).
  3. Keseimbangan tag <div> dan <section> di index.html.
  4. Semua handler WMS.* yang dipanggil dari HTML/template terdefinisi
     di app.js.
  5. Semua id elemen yang dirujuk JavaScript benar-benar ada
     (rujukan awalan dinamis seperti "sh-tot-" + kunci diterima bila ada
     id hasil generate dengan awalan itu).
  6. Semua aset yang didaftarkan sw.js benar-benar ada di repo.
  7. Tidak ada id statis ganda di index.html.
  8. Versi sinkron: APP_VERSION, AndroidManifest versionCode/
     versionName, build-apk.sh, nama APK hasil, dan cache sw.js.
  9. Salinan assets APK identik berkas root; penanda v4.3-v4.14
     (cuaca fetch ulang, anti-overscroll, Atas saja tanpa Home,
     header ikut gulir, anti-regresi gulir sentuh) tidak hilang.
 10. Ikon selalu SVG/vektor (aturan Wahyu): tidak ada emoticon/emoji
     sebagai ikon/dekorasi di web maupun widget; background widget
     bitmap native, tombol refresh vector drawable.
 11. Peta rute Jurusan interaktif: SVG vektor offline proyeksi lon/lat,
     pan/zoom cubit+tombol, filter, detail simpul, penanda estimasi
     jadwal (bukan GPS), gestur tegak tetap menggulir halaman.
 12. App Widget native v4.8 terdaftar: 6 varian (strip 4x1, mini 2x1,
     ringkas 2x2, lebar 4x2, besar 4x3, stok 4x2) dengan ukuran awal/
     minResize kecil, receiver + provider info + layout RemoteViews
     bertekstur kartu aplikasi dalam (putih kebiruan datar, border
     slate lembut) + garis progres tipis (tanpa gambar forklift/
     truk, tanpa efek cahaya), tombol refresh pil putih, jembatan
     AndroidBridge.updateWidgetData ke SharedPreferences, dan build
     script mengompilasi semua Java. Perbaikan v4.7
     (bitmap aman Binder, preview khusus, fitXY) tidak boleh hilang.
 13. Tipografi Jurusan v4.9: panel detail tidak patah per suku kata,
     legenda grid, pil tujuan tidak tertutup tombol Atas/dock.
 14. Widget simpel: tanpa teks cuaca/suhu/lokasi/live/cache di semua
     varian dan pratinjau.
 15. Widget tidak blank putih: receiver exported=true, onEnabled
     menggambar isi, fallback kartu terang, dan layout hanya memakai view
     beranotasi @RemoteView. Elemen <Space> dilarang: inflasinya
     gagal di proses launcher (placeholder putih) tanpa exception
     ke aplikasi, akar blank varian ringkas/lebar/besar/stok v4.12
     sementara strip/mini tanpa <Space> tampil normal.
 16. Input modal terang v4.12: kolom Import KakaoTalk dan input
     modal putih lain terang, bukan hitam pekat dari color-scheme
     dark akar; teks/kursor/placeholder/ikon kalender kontras.
 17. Widget 2x2 utama v4.14: tulisan besar, refresh sebaris judul,
     tanpa baris Diperbarui, estimasi ringkas, teks inti tanpa
     ellipsis dan geometri teks terpanjang muat di ukuran minimum.
 18. Keadaan selesai widget v4.19: satu pesan selesai saja di semua
     varian, tanpa duplikat, dan pesan 2x2 dua baris utuh tanpa
     kata Selesai kepotong.
 20. Ukuran widget sesuai nama v4.20: targetCell/min/minResize
     semua varian mengikuti rumus sel Android 70*sel-30 dp
     (1=40, 2=110, 3=180, 4=250); 2x2 benar-benar 2x2 bukan
     dipaksa 3x3 oleh minimum 180x180dp, dan isi 2x2 muat sel
     nyata ~148x146dp keadaan selesai maupun belum selesai.
 19. Widget tekstur aplikasi dalam v4.17: background semua varian
     kartu iOS terang aplikasi Cold WMS (putih kebiruan datar,
     border slate lembut, teks slate gelap, aksen biru/teal,
     tombol pil putih). Efek cahaya dan adegan latar dinamis
     dilarang kembali di renderer, penyimpanan, payload,
     drawable, layout, dan deskripsi.

Keluar dengan kode 0 bila bersih, 1 bila ada masalah.
"""

import re
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent

masalah = []
catatan = []


def baca(nama):
    path = ROOT / nama
    if not path.is_file():
        masalah.append(f"Berkas hilang: {nama}")
        return ""
    return path.read_text(encoding="utf-8")


def cek_berkas_dan_urutan(idx):
    for nama in ("index.html", "style.css", "app.js", "sky.js", "sw.js", "manifest.json"):
        if not (ROOT / nama).is_file():
            masalah.append(f"Berkas inti tidak ada: {nama}")
    for rujukan in ('href="./style.css"', 'src="./app.js"', 'src="./sky.js"',
                    "https://cdn.tailwindcss.com"):
        if rujukan not in idx:
            masalah.append(f"index.html tidak memuat: {rujukan}")
    pos_app = idx.find('src="./app.js"')
    pos_sky = idx.find('src="./sky.js"')
    if -1 not in (pos_app, pos_sky) and not (pos_app < pos_sky):
        masalah.append("Urutan script salah: harus app.js -> sky.js")
    if "<style" in idx:
        masalah.append("index.html masih memuat blok <style> inline; CSS harus di style.css")


def cek_sintaks_js():
    node = shutil.which("node")
    if not node:
        catatan.append("node tidak ditemukan; pemeriksaan sintaks JS dilewati.")
        return
    for nama in ("app.js", "sky.js", "sw.js"):
        path = ROOT / nama
        if not path.is_file():
            continue
        hasil = subprocess.run([node, "--check", str(path)],
                               capture_output=True, text=True)
        if hasil.returncode != 0:
            pesan = (hasil.stderr or hasil.stdout).strip().splitlines()
            masalah.append(f"Sintaks JS rusak di {nama}: " +
                           (pesan[0] if pesan else "node --check gagal"))


def cek_keseimbangan_tag(idx):
    for tag in ("div", "section"):
        buka = len(re.findall(r"<%s[\s>]" % tag, idx))
        tutup = len(re.findall(r"</%s>" % tag, idx))
        if buka != tutup:
            masalah.append(
                f"Tag <{tag}> tidak seimbang di index.html: "
                f"{buka} buka vs {tutup} tutup")
        else:
            catatan.append(f"Tag <{tag}> seimbang: {buka} pasang.")


def cek_handler_wms(idx, app, sky):
    awal = app.find("window.WMS = {")
    if awal == -1:
        masalah.append("window.WMS tidak ditemukan di app.js")
        return
    blok = app[awal:]
    terdefinisi = set(re.findall(r"^ {8}([A-Za-z_$][\w$]*):", blok, re.M))
    terdefinisi |= set(re.findall(r"window\.WMS\.([A-Za-z_$][\w$]*)\s*=", app))
    terpakai = set(re.findall(r"WMS\.([A-Za-z_$][\w$]*)", idx + app + sky))
    hilang = sorted(terpakai - terdefinisi)
    for nama in hilang:
        masalah.append(f"Handler WMS.{nama} dipanggil tetapi tidak terdefinisi di app.js")
    catatan.append(
        f"Handler WMS: {len(terpakai)} terpakai, {len(terdefinisi)} terdefinisi, "
        f"{len(hilang)} hilang.")


def cek_id(idx, app, sky):
    semua = idx + app + sky
    terdefinisi = set(re.findall(r'id="([^"]+)"', semua))
    terdefinisi |= set(re.findall(r"id='([^']+)'", semua))
    terdefinisi |= set(re.findall(r'\.id\s*=\s*"([^"]+)"', app + sky))

    pola_rujukan = [
        r'\bel\("([^"]+)"\)',
        r'\bsetText\("([^"]+)"',
        r'\bsetHTML\("([^"]+)"',
        r'\bsetVal\("([^"]+)"',
        r'\bshowEl\("([^"]+)"',
        r'getElementById\("([^"]+)"\)',
        r'querySelector\("#([A-Za-z0-9_-]+)"\)',
    ]
    dirujuk = set()
    for pola in pola_rujukan:
        dirujuk |= set(re.findall(pola, app + sky))

    hilang = []
    for ref in sorted(dirujuk):
        if ref in terdefinisi:
            continue
        # Rujukan awalan dinamis, mis. setText("sh-tot-" + kunci):
        # sah bila ada id hasil generate dengan awalan yang sama.
        if ref.endswith("-") and any(d.startswith(ref) for d in terdefinisi):
            continue
        hilang.append(ref)
    for ref in hilang:
        masalah.append(f"Id dirujuk JavaScript tetapi tidak ada: {ref}")
    catatan.append(
        f"Id elemen: {len(dirujuk)} dirujuk, {len(terdefinisi)} terdefinisi, "
        f"{len(hilang)} hilang.")

    # Id statis ganda di index.html (template JS boleh berulang per item).
    id_statis = re.findall(r'id="([^"]+)"', idx)
    ganda = sorted({i for i in id_statis if id_statis.count(i) > 1})
    for i in ganda:
        masalah.append(f"Id statis ganda di index.html: {i}")


def cek_aset_sw(sw):
    cocok = re.search(r"const ASSETS = \[(.*?)\];", sw, re.S)
    if not cocok:
        masalah.append("Daftar ASSETS tidak ditemukan di sw.js")
        return
    aset = re.findall(r"'([^']+)'", cocok.group(1))
    for a in aset:
        if a in ("./",):
            continue
        nama = a[2:] if a.startswith("./") else a
        if not (ROOT / nama).is_file():
            masalah.append(f"Aset sw.js tidak ada di repo: {a}")
    catatan.append(f"Aset sw.js: {len(aset)} terdaftar, semua diperiksa keberadaannya.")



def cek_versi_dan_penanda(idx, app, sky, sw):
    """Versi rilis satu sumber kebenaran; drift = gagal (cacat v4.2:
    manifest basi 14/2.3 menang atas build script 33/4.2)."""
    def satu(pola, teks, nama):
        m = re.search(pola, teks)
        if not m:
            masalah.append(f"Versi tidak ditemukan: {nama}")
            return None
        return m.group(1)
    manifest = baca("app/src/main/AndroidManifest.xml")
    build = baca("build-apk.sh")
    style = baca("style.css")
    app_v = satu(r'APP_VERSION = "([^"]+)"', app, "APP_VERSION app.js")
    man_name = satu(r'android:versionName="([^"]+)"', manifest, "versionName AndroidManifest")
    man_code = satu(r'android:versionCode="(\d+)"', manifest, "versionCode AndroidManifest")
    build_name = satu(r'--version-name "([^"]+)"', build, "build-apk.sh --version-name")
    build_code = satu(r"--version-code (\d+)", build, "build-apk.sh --version-code")
    final = satu(r'FINAL="\$OUT_DIR/Cold-WMS-v([^"]+)\.apk"', build, "nama APK hasil build-apk.sh")
    cache = satu(r"CACHE_NAME = 'cold-wms-v([0-9.]+)-[0-9]+'", sw, "cache sw.js")
    nama_versi = {"APP_VERSION": app_v, "AndroidManifest": man_name,
                  "build-apk.sh": build_name, "nama APK": final, "cache sw.js": cache}
    if len({v for v in nama_versi.values() if v}) > 1:
        masalah.append("Versi tidak sinkron: " +
                       ", ".join(f"{k}={v}" for k, v in nama_versi.items()))
    if man_code and build_code and man_code != build_code:
        masalah.append(f"versionCode tidak sinkron: AndroidManifest={man_code} vs build-apk.sh={build_code}")
    if app_v and man_code and man_code == build_code and len({v for v in nama_versi.values() if v}) == 1 and all(nama_versi.values()):
        catatan.append(f"Versi sinkron: v{app_v} versionCode {man_code} di app/manifest/build/cache.")
    # Salinan assets APK tidak boleh drift dari berkas root.
    for nama in ("index.html", "style.css", "app.js", "sky.js", "sw.js"):
        salinan = ROOT / "app/src/main/assets" / nama
        if not salinan.is_file():
            masalah.append(f"Salinan assets APK hilang: {nama}")
        elif salinan.read_bytes() != (ROOT / nama).read_bytes():
            masalah.append(f"Salinan assets APK drift dari root: {nama} (salin ulang sebelum push)")
    # Penanda perbaikan v4.3-v4.5 tidak boleh hilang diam-diam.
    # Anti-regresi gulir v4.4: overflow-x:hidden di html/body +
    # overscroll-behavior:none di body mengunci gulir sentuh
    # (mentok di header). Kombinasi itu dilarang kembali.
    wajib = [
        ("sky.js fetch ulang berkala", "setInterval(fetchWeather, REFRESH_MS)" in sky),
        ("sky.js fetch saat online", 'addEventListener("online", fetchWeather)' in sky),
        ("sky.js label cache jujur", "belum live" in sky),
        ("style anti-overscroll html", "overscroll-behavior: none" in style),
        ("style gulir overflow-x clip", style.count("overflow-x: clip") >= 2),
        ("style gulir overflow-y visible", style.count("overflow-y: visible") >= 2),
        ("style gulir body overscroll auto", "overscroll-behavior: auto" in style),
        ("style gulir touch-action pan", "touch-action: pan-x pan-y" in style),
        ("style modal gulir contain", "overscroll-behavior: contain" in style),
        ("style tanpa kunci gulir body", not re.search(
            r"body\s*\{[^}]*overscroll-behavior:\s*none", style)),
        ("style langit lewat tepi bawah", "100lvh + 288px" in style),
        ("index tanpa tombol Home melayang", 'id="btn-float-home"' not in idx and "goHomeFloat" not in idx),
        ("app tanpa handler Home melayang", "goHomeFloat" not in app),
        ("index tombol Atas", 'id="btn-float-top"' in idx),
        ("app handler Atas", "scrollTopFloat" in app),
        ("header tidak sticky/fixed di index", not re.search(
            r'<header[^>]*class="[^"]*\b(?:sticky|fixed)\b', idx)),
        ("header statis ikut gulir", ".lg-header { position: static !important; top: auto !important; }" in style),
        ("dock bawah tetap fixed", bool(re.search(
            r"\.bottom-nav\s*\{[^}]*position:\s*fixed", style, re.S))),
    ]
    for nama, ok in wajib:
        if not ok:
            masalah.append(f"Penanda v4.3-v4.14 hilang: {nama}")
    catatan.append("Penanda v4.3-v4.14 diperiksa: cuaca live, anti-overscroll, Atas tanpa Home, header ikut gulir, anti-regresi gulir.")
    # App Widget native v4.8 (dipertahankan di v4.12): harus terdeteksi di daftar widget Android.
    widget_info = baca("app/src/main/res/xml/cold_wms_widget_info.xml")
    widget_layout = baca("app/src/main/res/layout/widget_cold_wms.xml")
    widget_provider = baca("app/src/main/java/id/cold/wms/ColdWmsWidgetProvider.java")
    widget_store = baca("app/src/main/java/id/cold/wms/ColdWmsWidgetStore.java")
    main_activity = baca("app/src/main/java/id/cold/wms/MainActivity.java")
    strings = baca("app/src/main/res/values/strings.xml")
    widget_wajib = [
        ("manifest receiver widget", ".ColdWmsWidgetProvider" in manifest),
        ("manifest action APPWIDGET_UPDATE", "android.appwidget.action.APPWIDGET_UPDATE" in manifest),
        ("manifest meta-data provider", "android.appwidget.provider" in manifest and "@xml/cold_wms_widget_info" in manifest),
        ("label widget jelas", "widget_name" in strings and "Cold WMS" in strings),
        ("provider info layout", 'android:initialLayout="@layout/widget_cold_wms"' in widget_info),
        ("provider info preview khusus", 'android:previewLayout="@layout/preview_widget_cold_wms"' in widget_info),
        ("provider info resize", 'android:resizeMode="horizontal|vertical"' in widget_info),
        ("provider info kategori home", 'android:widgetCategory="home_screen"' in widget_info),
        ("layout id stok/antrean/progres/update", all(x in widget_layout for x in (
            "@+id/widget_stock", "@+id/widget_queue", "@+id/widget_progress",
            "@+id/widget_progress_text", "@+id/widget_updated", "@+id/widget_empty"))),
        ("layout petunjuk tanpa data", "Buka aplikasi Cold WMS" in widget_layout),
        ("provider RemoteViews + klik buka aplikasi", "RemoteViews" in widget_provider and "MainActivity.class" in widget_provider and "setOnClickPendingIntent" in widget_provider),
        ("store SharedPreferences + update semua", "getSharedPreferences" in widget_store and "updateAppWidget" in widget_store),
        ("jembatan native updateWidgetData", "public void updateWidgetData" in main_activity and "ColdWmsWidgetStore.saveAndUpdate" in main_activity),
        ("JS publishWidgetData", "function publishWidgetData" in app and "AndroidBridge.updateWidgetData" in app),
        ("build kompilasi semua Java", "find \"$BUILD/gen\" \"$APP/java\" -name '*.java'" in build),
    ]
    for nama, ok in widget_wajib:
        if not ok:
            masalah.append(f"App Widget v4.8-v4.14 hilang: {nama}")
    # Varian widget: ringkas, lebar, daftar, stok/progres terdaftar terpisah.
    varian = [
        ("Strip", "widget_strip_name", "cold_wms_widget_strip_info", "widget_cold_wms_strip"),
        ("Mini", "widget_mini_name", "cold_wms_widget_mini_info", "widget_cold_wms_mini"),
        ("Compact", "widget_compact_name", "cold_wms_widget_compact_info", "widget_cold_wms_compact"),
        ("Wide", "widget_wide_name", "cold_wms_widget_wide_info", "widget_cold_wms_wide"),
        ("List", "widget_list_name", "cold_wms_widget_list_info", "widget_cold_wms_list"),
    ]
    for nama, label, info, layout in varian:
        info_teks = baca(f"app/src/main/res/xml/{info}.xml")
        layout_teks = baca(f"app/src/main/res/layout/{layout}.xml")
        provider_teks = baca(f"app/src/main/java/id/cold/wms/ColdWmsWidget{nama}Provider.java")
        cek_varian = [
            (f"manifest receiver {nama}", f".ColdWmsWidget{nama}Provider" in manifest and f"@xml/{info}" in manifest and f"@string/{label}" in manifest),
            (f"label {nama}", label in strings),
            (f"provider info {nama}", f'android:initialLayout="@layout/{layout}"' in info_teks and f'android:previewLayout="@layout/preview_{layout}"' in info_teks and 'android:resizeMode="horizontal|vertical"' in info_teks),
            (f"layout {nama} sisa truk/estimasi", "@+id/widget_remaining" in layout_teks and "@+id/widget_next_eta" in layout_teks),
            (f"provider class {nama}", f"class ColdWmsWidget{nama}Provider extends ColdWmsWidgetProvider" in provider_teks),
        ]
        for nama_cek, ok in cek_varian:
            if not ok:
                masalah.append(f"Varian App Widget hilang: {nama_cek}")
    payload_wajib = [
        ("JS payload sisaTruk", "sisaTruk: pend" in app),
        ("JS estimasi dari schedTime", "function widgetEtaLabel" in app and "parseClockMinutes(item.schedTime)" in app),
        ("JS label estimasi jujur", "Estimasi ±" in app and "Estimasi belum ada" in app and "lewat" in app),
        ("JS antrean kosong rapi", "Antrean hari ini selesai" in app),
        ("JS queue payload", "queue: queue" in app and "nextCenter" in app),
        ("JS tanpa nomor HP ke widget", "phone" not in app[app.find("function publishWidgetData"):app.find("function renderHeaderAndWidgets")]),
        ("native payload JSON", "saveJsonAndUpdate" in widget_store and "KEY_NEXT_ETA" in widget_store and "KEY_QUEUE_JSON" in widget_store),
        ("native update semua varian", all(x in widget_store for x in ("ColdWmsWidgetCompactProvider.class", "ColdWmsWidgetWideProvider.class", "ColdWmsWidgetListProvider.class"))),
        ("layout daftar 4 baris", all(x in baca("app/src/main/res/layout/widget_cold_wms_list.xml") for x in ("widget_row_1", "widget_row_4"))),
        ("JS payload widget tanpa data latar dinamis", "weatherPayload" not in app
            and "weather:" not in app and "__coldWmsPublishWidget" not in app
            and "__coldWmsPublishWidget" not in sky),
        ("native tanpa simpan/ambil data latar dinamis", all(x not in widget_store for x in (
            "KEY_WX", "KEY_FRAME", "maybeFetchWeather", "api.open-meteo.com"))),
        ("native update semua 6 varian", all(x in widget_store for x in ("ColdWmsWidgetStripProvider.class", "ColdWmsWidgetMiniProvider.class"))),
    ]
    for nama, ok in payload_wajib:
        if not ok:
            masalah.append(f"Payload App Widget hilang: {nama}")
    # Background bitmap: tekstur kartu aplikasi dalam + garis progres tipis.
    scene = baca("app/src/main/java/id/cold/wms/ColdWmsWidgetScene.java")
    strip_info = baca("app/src/main/res/xml/cold_wms_widget_strip_info.xml")
    mini_info = baca("app/src/main/res/xml/cold_wms_widget_mini_info.xml")
    strip_layout = baca("app/src/main/res/layout/widget_cold_wms_strip.xml")
    background_wajib = [
        ("strip 4x1 target cell", 'android:targetCellWidth="4"' in strip_info and 'android:targetCellHeight="1"' in strip_info),
        ("strip minHeight kecil 40dp", 'android:minHeight="40dp"' in strip_info and 'android:minResizeHeight="40dp"' in strip_info),
        ("mini 2x1 target cell", 'android:targetCellWidth="2"' in mini_info and 'android:targetCellHeight="1"' in mini_info),
        ("mini min kecil", 'android:minWidth="110dp"' in mini_info and 'android:minHeight="40dp"' in mini_info),
        ("strip layout sisa/estimasi/progres/background", all(x in strip_layout for x in (
            "@+id/widget_remaining", "@+id/widget_next_eta", "@+id/widget_progress_text",
            "@+id/widget_scene", "@+id/widget_refresh"))),
        ("semua layout berbackground + refresh", all(
            "@+id/widget_scene" in baca(f"app/src/main/res/layout/{n}.xml")
            and "@+id/widget_refresh" in baca(f"app/src/main/res/layout/{n}.xml")
            for n in ("widget_cold_wms_strip", "widget_cold_wms_mini", "widget_cold_wms_compact",
                      "widget_cold_wms_wide", "widget_cold_wms_list", "widget_cold_wms"))),
        ("scene garis progres kartu", all(x in scene for x in (
            "progressLineStartFraction", "progressLineEndFraction",
            "progressLineFillEndFraction", "progressLineYFraction",
            "drawProgressLine", "progressFraction"))),
        ("scene selesai 상차 완료", "isDone" in scene and "상차 완료" in scene),
        ("scene kartu aplikasi tanpa adegan dinamis", all(x in scene for x in (
            "Tekstur widget disamakan dengan aplikasi dalamnya",
            "CARD_TOP", "CARD_MID", "CARD_BOTTOM", "drawCardSurface"))
            and all(x not in scene for x in (
                "modeOf", "phaseOf", "paletteFor", "weatherCode", "cloudCover",
                "sunriseMin", "sunsetMin", "nowMin", "frame", "orbGlow",
                '"rain"', '"snow"', '"fog"', '"thunder"', '"clear"', '"night"'))),
        ("scene bitmap RemoteViews", "setImageViewBitmap" in widget_provider and "ColdWmsWidgetScene.render" in widget_provider),
        ("provider refresh tanpa teks cuaca", "ACTION_REFRESH" in widget_provider
            and "weatherLabel" not in widget_provider and "widget_weather" not in widget_provider
            and "· live" not in widget_provider and "· cache" not in widget_provider),
        ("provider ketuk ke Dispatch", '"openTab", "dispatch"' in widget_provider),
        ("store tik hemat estimasi/progres", "scheduleTick" in widget_store and "setInexactRepeating" in widget_store),
        ("versi 4.28 code 59", app_v == "4.28" and man_code == "59"),
        ("tabel round stepper seragam pil renggang v4.28", ".tbl-round thead th:last-child { border-top-right-radius: 15px; }" in style and "pal-stepper" in idx and ".footer-pills" in style and "gap: 8px" in style),
        ("header seragam v4.25", ".lg-header.hdr-panel { border-radius: 24px !important; }" in style and "Cam<br>Scanner" in idx),
        ("tanggal utuh Edit polos Urungkan renggang v4.26", ".hdr-date-input" in style and "font-size: 12.5px" in style and "kpi-edit-plain" in idx),
        ("Edit tanpa kotak Urungkan renggang kartu seragam v4.27", "backdrop-filter: none !important" in style and "margin:40px auto 34px" in idx and ".kpi-uniform { border-radius: 24px" in style),
        ("header panel v4.23", "hdr-panel" in idx and "hdr-actions" in idx and ".hdr-action" in style),
    ]
    for nama, ok in background_wajib:
        if not ok:
            masalah.append(f"Background App Widget v4.20 hilang: {nama}")
    # Anti-regresi v4.7+v4.8: bitmap RemoteViews tidak boleh melewati
    # Binder, background tidak boleh centerCrop, pratinjau tidak boleh
    # kosong, dan gambar forklift/truk tidak boleh kembali.
    semua_layout = ["widget_cold_wms_strip", "widget_cold_wms_mini",
                    "widget_cold_wms_compact", "widget_cold_wms_wide",
                    "widget_cold_wms_list", "widget_cold_wms"]
    anti = [
        ("bitmap dibatasi MAX_SCENE_PIXELS", "MAX_SCENE_PIXELS = 140000" in widget_provider
            and "sceneSize(kind, options" in widget_provider),
        ("tanpa bitmap raksasa v4.6", "800, 600" not in widget_provider
            and "800, 440" not in widget_provider and "880, 220" not in widget_provider),
        ("ukuran widget options + resize", "OPTION_APPWIDGET_MIN_WIDTH" in widget_provider
            and "onAppWidgetOptionsChanged" in widget_provider),
        ("semua layout fitXY tanpa centerCrop", all(
            'android:scaleType="fitXY"' in baca(f"app/src/main/res/layout/{n}.xml")
            and "centerCrop" not in baca(f"app/src/main/res/layout/{n}.xml")
            for n in semua_layout)),
        ("pratinjau khusus semua varian", all(
            (ROOT / f"app/src/main/res/layout/preview_{n}.xml").is_file()
            and "widget_preview_scene" in baca(f"app/src/main/res/layout/preview_{n}.xml")
            and "ProgressBar" not in baca(f"app/src/main/res/layout/preview_{n}.xml")
            for n in semua_layout)),
        ("strip dua baris tanpa teks cuaca", "@+id/widget_weather" not in strip_layout
            and strip_layout.count('android:orientation="horizontal"') >= 2),
        ("semua varian+pratinjau tanpa teks cuaca/suhu/live", all(
            "@+id/widget_weather" not in baca(f"app/src/main/res/layout/{n}.xml")
            and "@+id/widget_weather" not in baca(f"app/src/main/res/layout/preview_{n}.xml")
            and not re.search(r'android:text="[^"]*(?:cuaca|sebagian cerah|berawan|°C|suhu|live|cache|Eumseong)',
                              baca(f"app/src/main/res/layout/{n}.xml")
                              + baca(f"app/src/main/res/layout/preview_{n}.xml"), re.I)
            for n in semua_layout)),
        ("tanpa data latar dinamis widget", all(x not in widget_store for x in (
            "KEY_WX", "wx_", "scene_frame", "maybeFetchWeather"))),
        ("tanpa gambar forklift/truk di scene", all(x not in scene for x in (
            "drawForklift", "drawTruck", "drawPallet", "forkliftXFraction",
            "truckRearFraction", "truckRightFraction"))),
        ("tanpa forklift di layout/pratinjau/strings", "forklift" not in (
            "".join(baca(f"app/src/main/res/layout/{n}.xml") for n in semua_layout)
            + "".join(baca(f"app/src/main/res/layout/preview_{n}.xml") for n in semua_layout)
            + baca("app/src/main/res/drawable/widget_preview_scene.xml")
            + strings).lower()),
        ("palet kartu aplikasi terang", "luminance" in scene
            and "CARD_TOP = 0xFFFFFFFF" in scene
            and "CARD_MID = 0xFFF4F8FC" in scene
            and "CARD_BOTTOM = 0xFFEAF3FA" in scene
            and "CARD_BORDER = 0xFFD9E5EF" in scene
            and "CARD_ACCENT = 0xFF0284C7" in scene),
        ("semua varian sisa/estimasi/progres/jurusan", all(
            all(x in baca(f"app/src/main/res/layout/{n}.xml") for x in (
                "@+id/widget_remaining", "@+id/widget_next_eta",
                "@+id/widget_progress_text"))
            and ("@+id/widget_next_center" in baca(f"app/src/main/res/layout/{n}.xml")
                 or "@+id/widget_row_1" in baca(f"app/src/main/res/layout/{n}.xml"))
            for n in semua_layout)),
        ("receiver widget exported true semua", manifest.count('android:exported="true"') >= 7
            and 'android:exported="false"' not in manifest),
        ("provider onEnabled + fallback kartu terang", "onEnabled" in widget_provider
            and "fallbackViews" in widget_provider
            and "widget_cold_wms_fallback" in widget_provider
            and "buildViewsInternal" in widget_provider),
        ("fallback layout kartu terang berteks", all(x in baca(
            "app/src/main/res/layout/widget_cold_wms_fallback.xml") for x in (
            "@drawable/widget_background", "@drawable/widget_preview_scene",
            "widget_fallback_root", "Ketuk untuk membuka aplikasi"))),
        ("initialLayout semua varian kartu terang", all(
            "@drawable/widget_background" in baca(f"app/src/main/res/layout/{n}.xml")
            and "@drawable/widget_preview_scene" in baca(f"app/src/main/res/layout/{n}.xml")
            for n in semua_layout)),
        ("store update fallback per widget", "fallbackViews(context)" in widget_store),
        # Akar blank putih v4.12: <Space> bukan @RemoteView, inflasi
        # RemoteViews gagal di launcher. Semua layout widget,
        # pratinjau, dan fallback hanya boleh memakai view RemoteViews.
        ("layout widget hanya view RemoteViews tanpa Space", all(
            set(re.findall(r"<([A-Za-z][A-Za-z0-9_.]*)",
                           baca(f"app/src/main/res/layout/{n}.xml")))
            <= {"FrameLayout", "LinearLayout", "RelativeLayout", "GridLayout",
                "TextView", "ImageView", "ImageButton", "Button",
                "ProgressBar", "Chronometer"}
            for n in semua_layout
            + [f"preview_{n}" for n in semua_layout]
            + ["widget_cold_wms_fallback"])),
        ("teks widget satu baris ellipsize", all(
            baca(f"app/src/main/res/layout/{n}.xml").count('android:maxLines="1"') >= 3
            and 'android:ellipsize="end"' in baca(f"app/src/main/res/layout/{n}.xml")
            for n in semua_layout if n != "widget_cold_wms_compact")),
    ]
    for nama, ok in anti:
        if not ok:
            masalah.append(f"Anti-regresi widget v4.7/v4.8 hilang: {nama}")
    # Widget 2x2 utama v4.14: Wahyu kebanyakan memakai 2x2.
    # Screenshot: estimasi dan Diperbarui kepotong ellipsis, teks kecil.
    compact_layout = baca("app/src/main/res/layout/widget_cold_wms_compact.xml")
    compact_preview = baca("app/src/main/res/layout/preview_widget_cold_wms_compact.xml")
    compact_info = baca("app/src/main/res/xml/cold_wms_widget_compact_info.xml")
    def ukuran_teks(layout, view_id):
        m = re.search(r'android:id="@\+id/' + view_id + r'"[^>]*android:textSize="([0-9.]+)sp"',
                      layout, re.S)
        return float(m.group(1)) if m else 0
    def blok_view(layout, view_id):
        m = re.search(r'<TextView[^>]*android:id="@\+id/' + view_id + r'"[^>]*/>', layout, re.S)
        return m.group(0) if m else ""
    def lebar_kiraan(teks, sp):
        # Faktor konservatif lebar glyph terhadap ukuran font:
        # Hangul penuh, Latin/digit sempit, spasi/tanda baca lebih sempit.
        total = 0.0
        for ch in teks:
            if "\uac00" <= ch <= "\ud7a3":
                total += 0.92
            elif ch == " ":
                total += 0.28
            elif ch in "·±:./-+()":
                total += 0.35
            elif ch.isdigit():
                total += 0.56
            else:
                total += 0.56
        return total * sp
    compact_inner_dp = 148 - 12 - 12  # sel 2x2 nyata launcher vivo
    compact_teks_terpanjang = [
        ("sisa truk", "10 truk", ukuran_teks(compact_layout, "widget_remaining")),
        ("jurusan", "인천11센터", ukuran_teks(compact_layout, "widget_next_center")),
        ("jurusan gabungan", "성남 / 곤지암", ukuran_teks(compact_layout, "widget_next_center")),
        ("estimasi", "±15:00 · 12j59m", ukuran_teks(compact_layout, "widget_next_eta")),
        ("estimasi lewat", "15:00 · +12j59m", ukuran_teks(compact_layout, "widget_next_eta")),
        ("rit", "Rit 10/10 · 100%", ukuran_teks(compact_layout, "widget_progress_text")),
        ("selesai baris 1", "상차 완료 ·", ukuran_teks(compact_layout, "widget_done")),
        ("selesai baris 2", "Selesai", ukuran_teks(compact_layout, "widget_done")),
    ]
    compact_wajib = [
        ("2x2 benar-benar 2x2 bukan 3x3", all(x in compact_info for x in (
            'android:targetCellWidth="2"', 'android:targetCellHeight="2"',
            'android:minWidth="110dp"', 'android:minHeight="110dp"',
            'android:minResizeWidth="110dp"', 'android:minResizeHeight="110dp"',
            'android:previewLayout="@layout/preview_widget_cold_wms_compact"',
            'android:description="@string/widget_compact_description"'))
            and '180dp' not in compact_info),
        ("2x2 deskripsi tampil", "2×2 utama: sisa truk besar" in strings),
        ("2x2 tanpa baris Diperbarui", "@+id/widget_updated" not in compact_layout
            and 'android:text="Diperbarui' not in compact_layout
            and 'android:text="Diperbarui' not in compact_preview),
        ("2x2 teks inti tanpa ellipsis", "android:ellipsize" not in compact_layout
            and "android:ellipsize" not in compact_preview),
        ("2x2 sisa truk terbesar muat sel nyata",
            ukuran_teks(compact_layout, "widget_remaining") == 32
            and ukuran_teks(compact_layout, "widget_next_center") == 15
            and ukuran_teks(compact_layout, "widget_next_eta") == 15
            and ukuran_teks(compact_layout, "widget_progress_text") == 14
            and ukuran_teks(compact_layout, "widget_done") == 15),
        ("2x2 refresh sebaris judul tidak menimpa",
            compact_layout.find("@+id/widget_refresh")
            < compact_layout.find("@+id/widget_data")
            and 'android:layout_gravity="top|end"' not in compact_layout),
        ("2x2 estimasi ringkas provider", "compactEtaLabel" in widget_provider
            and '"Belum estimasi"' in widget_provider
            and 'out.replace("j ", "j")' in widget_provider),
        ("2x2 selesai satu pesan utuh dua baris", all(x in widget_provider for x in (
            '"상차 완료 ·\\nSelesai"',
            "R.id.widget_next_center, View.GONE",
            "R.id.widget_next_eta, View.GONE",
            "R.id.widget_done, View.VISIBLE"))
            and 'android:maxLines="2"' in blok_view(compact_layout, "widget_done")
            and "android:ellipsize" not in blok_view(compact_layout, "widget_done")),
        ("2x2 preview cermin isi", all(x in compact_preview for x in (
            "1 truk", "시흥1(쿠팡)", "±15:00 · 38m", "Rit 9/10 · 90%",
            "@drawable/ic_widget_refresh"))),
        ("2x2 teks terpanjang muat tanpa ellipsis", all(
            lebar_kiraan(teks, sp) <= compact_inner_dp
            for _nama, teks, sp in compact_teks_terpanjang)),
    ]
    for nama, ok in compact_wajib:
        if not ok:
            masalah.append(f"Widget 2x2 v4.20 hilang: {nama}")
    # Audit ukuran v4.20: nama varian = targetCell, dan min/minResize
    # mengikuti rumus sel Android 70*sel-30 dp. Minimum 180dp lama
    # pada 2x2 adalah rumus 3 sel, sehingga launcher vivo memaksanya
    # menempati 3x3 walau namanya 2x2; varian 4 sel lama minimumnya
    # 180dp (3 sel) juga tidak sesuai namanya.
    def dp_sel(sel):
        return 70 * sel - 30
    ukuran_varian = [
        ("Strip 4x1", "cold_wms_widget_strip_info", 4, 1),
        ("Mini 2x1", "cold_wms_widget_mini_info", 2, 1),
        ("Sisa Truk 2x2", "cold_wms_widget_compact_info", 2, 2),
        ("Truk Berikutnya 4x2", "cold_wms_widget_wide_info", 4, 2),
        ("Antrean Truk 4x3", "cold_wms_widget_list_info", 4, 3),
        ("Stok & Progres 4x2", "cold_wms_widget_info", 4, 2),
    ]
    for nama, berkas, sel_w, sel_h in ukuran_varian:
        info = baca(f"app/src/main/res/xml/{berkas}.xml")
        wajib_info = (
            f'android:targetCellWidth="{sel_w}"',
            f'android:targetCellHeight="{sel_h}"',
            f'android:minWidth="{dp_sel(sel_w)}dp"',
            f'android:minHeight="{dp_sel(sel_h)}dp"',
            f'android:minResizeWidth="{dp_sel(sel_w)}dp"',
            f'android:minResizeHeight="{dp_sel(sel_h)}dp"',
        )
        if not all(x in info for x in wajib_info):
            masalah.append(
                f"Ukuran widget v4.20 tidak sesuai nama: {nama} "
                f"harus target {sel_w}x{sel_h} min/minResize "
                f"{dp_sel(sel_w)}x{dp_sel(sel_h)}dp")
    # Geometri tinggi 2x2 di sel nyata ~146dp: padding 6+12, kepala
    # 28, sisa truk 32sp (~37), baris 15sp (~18), rit 14sp (~17),
    # margin 2. Selesai: jurusan/estimasi disembunyikan, pesan dua
    # baris 15sp. Belum selesai: jurusan satu baris + estimasi + rit.
    tinggi_selesai = 6 + 28 + 37 + 2 + 17 + 2 + 2 * 18 + 12
    tinggi_belum = 6 + 28 + 37 + 2 + 18 + 2 + 18 + 2 + 17 + 12
    if tinggi_selesai > 146 or tinggi_belum > 146:
        masalah.append(
            f"Isi 2x2 v4.20 kepotong bawah: selesai {tinggi_selesai}dp "
            f"belum {tinggi_belum}dp > sel nyata 146dp")
    catatan.append(
        "Ukuran widget v4.20 diperiksa: Strip 4x1 250x40, Mini 2x1 "
        "110x40, Sisa Truk 2x2 110x110, Truk Berikutnya 4x2 250x110, "
        "Antrean 4x3 250x180, Stok 4x2 250x110 (target/min/minResize); "
        f"isi 2x2 selesai {tinggi_selesai}dp dan belum selesai "
        f"{tinggi_belum}dp muat sel nyata 148x146dp.")
    # Widget tekstur aplikasi dalam v4.17: Wahyu tidak suka tampilan
    # efek cahaya glass, terlihat aneh. Tekstur widget disamakan
    # aplikasi dalamnya: kartu iOS terang putih kebiruan datar,
    # border slate lembut, teks slate gelap, aksen biru/teal.
    kartu_bg = baca("app/src/main/res/drawable/widget_background.xml")
    kartu_preview = baca("app/src/main/res/drawable/widget_preview_scene.xml")
    kartu_button = baca("app/src/main/res/drawable/widget_refresh_button.xml")
    layout_kartu = "".join(baca(f"app/src/main/res/layout/{n}.xml") for n in semua_layout)
    preview_kartu = "".join(baca(f"app/src/main/res/layout/preview_{n}.xml") for n in semua_layout)
    fallback_kartu = baca("app/src/main/res/layout/widget_cold_wms_fallback.xml")
    istilah_dinamis = ("matahari", "bulan", "awan", "hujan", "salju", "kabut",
                       "bintang", "petir", "ambience", "interaktif")
    istilah_cahaya = ("origin", "sheen", "specular", "frost", "glass",
                      "kaca buram", "highlight", "glow")
    semua_teks_widget = (scene + widget_provider + widget_store + kartu_bg
                         + kartu_preview + kartu_button + strings
                         + layout_kartu + preview_kartu + fallback_kartu)
    kartu_wajib = [
        ("scene kartu aplikasi datar tanpa lapisan cahaya", all(x in scene for x in (
            "Tekstur widget disamakan dengan aplikasi dalamnya",
            "drawCardSurface", "cardRadiusFraction", "CARD_BORDER",
            "CARD_ACCENT", "CARD_DONE", "CARD_TRACK"))),
        ("tanpa efek cahaya di widget", all(
            x not in semua_teks_widget.lower() for x in istilah_cahaya)
            and not (ROOT / "app/src/main/res/drawable/widget_glass_button.xml").exists()),
        ("tanpa bayangan teks widget", "shadowColor" not in (
            layout_kartu + preview_kartu + fallback_kartu)),
        ("scene tanpa adegan latar dinamis", all(x not in scene.lower() for x in istilah_dinamis)
            and all(x not in scene for x in ("modeOf", "phaseOf", "paletteFor", "frame"))),
        ("provider/store tanpa adegan latar dinamis", all(
            x not in (widget_provider + widget_store).lower() for x in istilah_dinamis)
            and all(x not in (widget_provider + widget_store) for x in (
                "KEY_WX", "KEY_FRAME", "maybeFetchWeather", "weatherCode"))),
        ("drawable/strings/layout tanpa label dinamis", all(
            x not in (kartu_bg + kartu_preview + kartu_button + strings
                      + layout_kartu + preview_kartu).lower()
            for x in istilah_dinamis)),
        ("drawable dasar kartu aplikasi membulat+border slate", all(x in kartu_bg for x in (
            'android:radius="24dp"', "#D9E5EF", "tekstur kartu aplikasi",
            "#FFFFFF", "#F4F8FC", "#EAF3FA"))),
        ("pratinjau kartu aplikasi datar", all(x in kartu_preview for x in (
            "tekstur kartu aplikasi", "#F8FBFE", "#EDF4FA", "#0284C7",
            "#D9E5EF", "#DCE7F0"))
            and all(x not in kartu_preview for x in (
                "#142638", "#23445C", "#10202F", "#5EEAD4"))),
        ("tombol refresh pil putih semua varian", 'android:shape="oval"' in kartu_button
            and "#FFFFFF" in kartu_button and "#D7E3EE" in kartu_button
            and layout_kartu.count("@drawable/widget_refresh_button") >= 6),
        ("deskripsi picker tekstur kartu aplikasi",
            strings.count("tekstur kartu aplikasi Cold WMS") >= 6),
        ("semua layout label kartu Cold WMS", all(
            "Kartu Cold WMS" in baca(f"app/src/main/res/layout/{n}.xml")
            and "Pratinjau kartu Cold WMS" in baca(f"app/src/main/res/layout/preview_{n}.xml")
            for n in semua_layout)),
        ("teks slate aksen aplikasi kontras di kartu terang", all(
            x in (layout_kartu + preview_kartu + fallback_kartu)
            for x in ("#0F172A", "#0369A1", "#047857", "#475569", "#5A6B80"))
            and all(x not in (layout_kartu + preview_kartu + fallback_kartu)
                    for x in ("#BAE6FD", "#6EE7B7", "#E2E8F0", "#CBD5E1", "#CFFAFE"))),
    ]
    for nama, ok in kartu_wajib:
        if not ok:
            masalah.append(f"Widget tekstur aplikasi dalam v4.17 hilang: {nama}")
    catatan.append(
        "Widget tekstur aplikasi dalam v4.17 diperiksa: kartu iOS "
        "terang putih kebiruan datar, border slate lembut, teks slate "
        "gelap, aksen biru/teal, tombol pil putih, tanpa efek cahaya "
        "dan tanpa adegan latar dinamis di renderer/penyimpanan/"
        "payload/drawable/layout/deskripsi.")
    # Keadaan selesai v4.18/v4.19: screenshot Wahyu strip dobel
    # "상차 완료 · antrean selesai" + "상차 완료 · Selesai 10/10",
    # 2x2 "0 truk" + "Tidak ada truk menunggu" + "Antrean selesai"
    # kepotong. Satu pesan selesai saja di semua enam varian.
    selesai_wajib = [
        ("tanpa frasa selesai duplikat provider", all(x not in widget_provider for x in (
            "antrean selesai", "Antrean selesai", "Selesai hari ini",
            "Antrean hari ini selesai", "selesai + \"/\" + total + \" selesai\""))),
        ("strip selesai satu baris utuh",
            '"상차 완료 · Selesai · Rit " + selesai' in widget_provider
            and "KIND_STRIP" in widget_provider),
        ("mini selesai satu baris utuh",
            '"상차 완료 · " + selesai' in widget_provider),
        ("strip/mini selesai sembunyikan data dobel",
            widget_provider.count("R.id.widget_data, View.GONE") >= 2),
        ("lebar/daftar selesai satu pesan field utama", all(x in widget_provider for x in (
            'setText(views, R.id.widget_next_center, "상차 완료 · Selesai")',
            'setText(views, R.id.widget_next_eta, "상차 완료 · Selesai")'))),
        ("antrean kosong satu pesan", widget_provider.count(
            '"Tidak ada truk menunggu"') == 3
            and "emptyQueue" in widget_provider),
        ("baris antrean tidak mengulang sisa truk",
            "Baris antrean mengulang angka sisa truk" in widget_provider),
        ("strip selesai muat satu baris", lebar_kiraan(
            "상차 완료 · Selesai · Rit 10/10", 13) <= 320 - 12 - 42),
        ("mini selesai muat satu baris", lebar_kiraan(
            "상차 완료 · 10/10", 12) <= 160 - 12 - 38),
        ("2x2 selesai dua baris eksplisit tanpa ellipsis",
            '"상차 완료 ·\\nSelesai"' in widget_provider
            and 'android:maxLines="2"' in blok_view(compact_layout, "widget_done")
            and "android:ellipsize" not in blok_view(compact_layout, "widget_done")
            and lebar_kiraan("상차 완료 ·", 17) <= compact_inner_dp
            and lebar_kiraan("Selesai", 17) <= compact_inner_dp),
        ("lebar selesai utuh di samping 0 truk",
            "COMPLEX_UNIT_SP, 20f" in widget_provider
            and lebar_kiraan("상차 완료 · Selesai", 20) <= 320 - 28 - 60),
        ("daftar selesai utuh di samping 0 truk",
            lebar_kiraan("상차 완료 · Selesai", 16) <= 320 - 28 - 60),
        ("stok selesai dua baris tanpa ellipsis",
            'android:maxLines="2" android:text="상차 완료 · Selesai"' in baca(
                "app/src/main/res/layout/widget_cold_wms.xml")
            and lebar_kiraan("상차 완료 · Selesai", 15) <= 320 - 28),
    ]
    for nama, ok in selesai_wajib:
        if not ok:
            masalah.append(f"Keadaan selesai widget v4.19 hilang: {nama}")
    catatan.append(
        "Keadaan selesai widget v4.19 diperiksa: satu pesan selesai "
        "di enam varian, strip/mini satu baris, 2x2 judul + 0 truk + "
        "Rit + pesan selesai dua baris eksplisit utuh tanpa ellipsis, "
        "lebar/daftar/stok utuh, tanpa duplikat antrean selesai.")
    catatan.append(
        "Widget 2x2 utama v4.20 diperiksa: sisa truk 32sp terbesar, "
        "jurusan/estimasi/selesai 15sp, rit 14sp, tanpa "
        "Diperbarui/ellipsis, refresh sebaris judul, teks terpanjang "
        "muat lebar isi sel nyata 124dp.")
    catatan.append("App Widget native diperiksa: 6 varian termasuk strip 4x1/mini 2x1, tekstur kartu aplikasi dalam + garis progres tipis tanpa forklift/truk dan tanpa teks cuaca/suhu/live, refresh pil putih, payload sisa truk/estimasi.")
    # Peta rute interaktif Jurusan: jangan kembali ke visualisasi statis.
    peta_wajib = [
        ("index wadah + kontrol peta", all(x in idx for x in (
            'id="route-map-wrap"', 'id="coupang-route-svg"', 'id="map-node-detail"',
            "WMS.zoomRouteMap", "WMS.resetRouteMap"))),
        ("index filter peta", all(x in idx for x in (
            'data-mfilter="all"', 'data-mfilter="coupang"', 'data-mfilter="pending"'))),
        ("app proyeksi lon/lat + origin", all(x in app for x in (
            "function routeMapProject", "ROUTE_MAP_ORIGIN", "36.9685", "127.5417"))),
        ("app pan zoom cubit", all(x in app for x in (
            "function initRouteMapGestures", "pointerdown", "pointermove", "pinch",
            "function zoomRouteMapAt", "route-map-world"))),
        ("gestur tegak scroll halaman", "page-scroll" in app and "window.scrollBy" in app),
        ("app detail simpul + KakaoMap", all(x in app for x in (
            "function renderRouteMapDetail", "Filter di Dispatch", "openKakaoMapWithCopy",
            "bukan GPS truk"))),
        ("app penanda estimasi truk", "route-map-next-marker" in app and "widgetEtaLabel(next" in app),
        ("app label anti-tumpuk", "placedLabels" in app and "candidates" in app),
        ("style peta sentuh + kontrol 44px", all(x in style for x in (
            ".route-map-wrap", "touch-action: none", ".route-map-btn", "width: 44px", "height: 44px"))),
        ("tanpa tile luar peta", "tile.openstreetmap" not in app and "maps.googleapis" not in app),
    ]
    for nama, ok in peta_wajib:
        if not ok:
            masalah.append(f"Peta rute interaktif hilang: {nama}")
    catatan.append("Peta rute interaktif diperiksa: SVG offline lon/lat, pan/zoom, filter, detail, estimasi bukan GPS.")
    # Anti-regresi v4.9: tulisan panel Jurusan tidak patah per suku kata.
    # Badge status tidak boleh menekan judul, nama Korea keep-all,
    # legenda grid, pil tidak masuk kolom tombol Atas.
    typo_wajib = [
        ("detail kepala bertumpuk", "route-detail-head" in app and "route-detail-eyebrow" in app
            and "route-detail-name" in app and "route-detail-status" in app),
        ("detail tanpa flex judul vs badge", "flex items-start justify-between gap-2" not in app[
            app.find("function renderRouteMapDetail"):app.find("function selectRouteMapCenter")]),
        ("detail nama keep-all satu baris", ".route-detail-name" in style
            and "word-break: keep-all" in style and "white-space: nowrap" in style),
        ("detail metadata per baris", "route-detail-eta" in app and "route-detail-truck" in app
            and ".route-detail-truck > span" in style),
        ("legenda grid 2 kolom", "route-map-legend" in idx and ".route-map-legend" in style
            and "grid-template-columns: repeat(2, minmax(0,1fr))" in style),
        ("pil ruang Atas dan bawah", "route-map-pills" in idx and ".route-map-pills" in style
            and "padding-right: 68px" in style and "padding-bottom: 76px" in style),
        ("pil nama keep-all", "route-map-pill-name" in app and ".route-map-pill-name" in style),
    ]
    for nama, ok in typo_wajib:
        if not ok:
            masalah.append(f"Anti-regresi tulisan patah v4.9 hilang: {nama}")
    catatan.append("Tipografi Jurusan v4.9 diperiksa: kepala panel bertumpuk, keep-all, legenda grid, pil bebas tombol Atas.")
    # Anti-regresi v4.12: input modal terang tidak hitam pekat.
    # Akar bug: html color-scheme:dark membuat kontrol form bawaan
    # hitam di modal putih. Modal harus color-scheme light dengan
    # permukaan/teks/kursor/placeholder/ikon kalender terang eksplisit.
    modal_wajib = [
        ("modal color-scheme light", ".ios-modal-backdrop { color-scheme: light; }" in style),
        ("input modal terang eksplisit", all(x in style for x in (
            ".ios-modal-backdrop input:not([type=\"hidden\"]):not([type=\"file\"])",
            ".ios-modal-backdrop select", ".ios-modal-backdrop textarea",
            "background-color: #f8fafc", "color: #0f172a",
            "caret-color: #0284c7", "border: 1px solid #cbd5e1 !important"))),
        ("placeholder modal kontras", ".ios-modal-backdrop textarea::placeholder" in style
            and "color: #64748b" in style),
        ("fokus modal terlihat", ".ios-modal-backdrop textarea:focus" in style
            and "background-color: #ffffff" in style
            and "rgba(2, 132, 199, 0.22)" in style),
        ("ikon kalender modal terang", 'input[type="date"]::-webkit-calendar-picker-indicator' in style
            and "filter: none" in style),
        ("option modal terang", ".ios-modal-backdrop select option" in style),
        ("file modal terang", 'input[type="file"]::file-selector-button' in style),
        ("input kaca terang dikunci", ".lg-input {" in style
            and "color-scheme: light" in style and ".lg-input::placeholder" in style),
        ("tanggal header terang", 'input[type="date"].lg-pill-btn' in style
            and "background-color: rgba(255, 255, 255, 0.82)" in style),
        ("placeholder kolom KakaoTalk", 'id="kakao-raw-text"' in idx
            and "Tempel teks jadwal KakaoTalk di sini" in idx),
        ("panel gelap Input Cepat tetap gelap", ".dark-glass-control" in style
            and "rgba(15, 23, 42, 0.78)" in style),
    ]
    for nama, ok in modal_wajib:
        if not ok:
            masalah.append(f"Anti-regresi input modal gelap v4.12 hilang: {nama}")
    catatan.append("Input modal terang v4.12 diperiksa: KakaoTalk dan modal putih lain terang, kursor/placeholder/kalender kontras, panel gelap tetap gelap.")

def cek_tanpa_emoji(idx, app, sky):
    """Aturan Wahyu: ikon pakai SVG/vektor, jangan emoticon/emoji.
    Pindai web + Java + res widget; huruf Korea dan tanda baca biasa
    (·, ±, —) bukan emoji dan tetap boleh."""
    pola = re.compile(
        "[\U0001F000-\U0001FAFF\u2600-\u27BF\u2B00-\u2BFF"
        "\u21BB\u2713\u2714\uFE0F]")
    sumber = [("index.html", idx), ("app.js", app), ("sky.js", sky),
              ("style.css", baca("style.css"))]
    for folder in ("app/src/main/java", "app/src/main/res"):
        for path in sorted((ROOT / folder).rglob("*")):
            if path.suffix in (".java", ".xml"):
                sumber.append((str(path.relative_to(ROOT)),
                               path.read_text(encoding="utf-8", errors="ignore")))
    for nama, teks in sumber:
        for i, baris in enumerate(teks.splitlines(), 1):
            cocok = pola.findall(baris)
            if cocok:
                masalah.append(
                    f"Emoji/emotikon sebagai ikon di {nama}:{i}: "
                    f"{''.join(cocok)} — ganti ikon SVG/vektor")
    # Tombol refresh widget harus ImageView vector drawable.
    for nama in ("widget_cold_wms_strip", "widget_cold_wms_mini",
                 "widget_cold_wms_compact", "widget_cold_wms_wide",
                 "widget_cold_wms_list", "widget_cold_wms"):
        layout = baca(f"app/src/main/res/layout/{nama}.xml")
        if "@drawable/ic_widget_refresh" not in layout or "<ImageView" not in layout:
            masalah.append(f"Tombol refresh {nama} bukan ImageView vector drawable")
    if not (ROOT / "app/src/main/res/drawable/ic_widget_refresh.xml").is_file():
        masalah.append("Vector drawable ic_widget_refresh.xml hilang")
    if "SVG_ALERT" not in app or "SVG_BLOCK" not in app:
        masalah.append("Ikon SVG peringatan/blokir hilang di app.js")
    catatan.append("Ikon SVG/vektor diperiksa: tanpa emoticon/emoji di web dan widget.")


def cek_izin_v422():
    """Izin optimal jujur v4.22: setiap izin manifest harus punya
    pemakai nyata di kode native; izin tak terpakai dilarang kembali."""
    manifest = baca("app/src/main/AndroidManifest.xml")
    main_act = baca("app/src/main/java/id/cold/wms/MainActivity.java")
    store = baca("app/src/main/java/id/cold/wms/ColdWmsWidgetStore.java")
    boot = baca("app/src/main/java/id/cold/wms/ColdWmsBootReceiver.java")
    wajib = [
        ("RECEIVE_BOOT_COMPLETED + receiver jadwal ulang tik",
         "RECEIVE_BOOT_COMPLETED" in manifest
         and "ColdWmsBootReceiver" in manifest
         and "BOOT_COMPLETED" in manifest
         and "MY_PACKAGE_REPLACED" in manifest
         and "updateAll" in boot),
        ("REQUEST_IGNORE_BATTERY_OPTIMIZATIONS + panduan",
         "REQUEST_IGNORE_BATTERY_OPTIMIZATIONS" in manifest
         and "ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS" in main_act
         and "maybeShowPermissionGuide" in main_act),
        ("ACCESS_NETWORK_STATE dipakai cek online",
         "ACCESS_NETWORK_STATE" in manifest
         and "ConnectivityManager" in main_act
         and "isOnline" in main_act),
        ("POST_NOTIFICATIONS + notifikasi sisa truk",
         "POST_NOTIFICATIONS" in manifest
         and "maybeNotifyTruckStatus" in store
         and "NotificationManager" in store
         and "REQ_NOTIFICATION" in main_act),
        ("tanpa izin tak terpakai",
         all(x not in manifest for x in (
             "android.permission.CAMERA",
             "android.permission.ACCESS_FINE_LOCATION",
             "android.permission.ACCESS_COARSE_LOCATION",
             "android.permission.SCHEDULE_EXACT_ALARM",
             "android.permission.USE_EXACT_ALARM"))),
    ]
    for nama, ok in wajib:
        if not ok:
            masalah.append(f"Izin optimal v4.22 hilang: {nama}")
    catatan.append(
        "Izin optimal v4.22 diperiksa: boot receiver, panduan baterai, "
        "cek jaringan, notifikasi sisa truk; tanpa CAMERA/lokasi/exact alarm.")


def main():
    idx = baca("index.html")
    app = baca("app.js")
    sky = baca("sky.js")
    sw = baca("sw.js")

    cek_berkas_dan_urutan(idx)
    cek_sintaks_js()
    cek_keseimbangan_tag(idx)
    cek_handler_wms(idx, app, sky)
    cek_id(idx, app, sky)
    cek_aset_sw(sw)
    cek_versi_dan_penanda(idx, app, sky, sw)
    cek_izin_v422()
    cek_tanpa_emoji(idx, app, sky)

    print(f"=== Gerbang pra-push Cold WMS ({ROOT}) ===")
    for c in catatan:
        print(f"  ok  {c}")
    if masalah:
        print(f"\nDitemukan {len(masalah)} masalah:")
        for m in masalah:
            print(f"  GAGAL  {m}")
        print("\nHasil: TIDAK LOLOS — perbaiki dulu sebelum push.")
        return 1
    print("\nHasil: LOLOS — aman untuk push / build APK.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
