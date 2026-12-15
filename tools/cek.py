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
  9. Salinan assets APK identik berkas root; penanda v4.3-v4.5
     (cuaca fetch ulang, anti-overscroll, Atas saja tanpa Home,
     header ikut gulir, anti-regresi gulir sentuh) tidak hilang.
 10. App Widget native terdaftar: receiver + provider info + layout
     RemoteViews + jembatan AndroidBridge.updateWidgetData ke
     SharedPreferences, dan build script mengompilasi semua Java.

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
    cache = satu(r"CACHE_NAME = 'cold-wms-v([^']+)-0'", sw, "cache sw.js")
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
            masalah.append(f"Penanda v4.3-v4.5 hilang: {nama}")
    catatan.append("Penanda v4.3-v4.5 diperiksa: cuaca live, anti-overscroll, Atas tanpa Home, header ikut gulir, anti-regresi gulir.")
    # App Widget native v4.5: harus terdeteksi di daftar widget Android.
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
        ("provider info preview", "android:previewLayout" in widget_info or "android:previewImage" in widget_info),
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
            masalah.append(f"App Widget v4.5 hilang: {nama}")
    # Varian widget: ringkas, lebar, daftar, stok/progres terdaftar terpisah.
    varian = [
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
            (f"provider info {nama}", f'android:initialLayout="@layout/{layout}"' in info_teks and "android:previewLayout" in info_teks and 'android:resizeMode="horizontal|vertical"' in info_teks),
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
    ]
    for nama, ok in payload_wajib:
        if not ok:
            masalah.append(f"Payload App Widget hilang: {nama}")
    catatan.append("App Widget native diperiksa: 4 varian, receiver, provider info, layout, payload sisa truk/estimasi.")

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
