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
  9. Salinan assets APK identik berkas root; penanda v4.3/v4.4
     (cuaca fetch ulang, anti-overscroll, Home/Atas, anti-regresi
     gulir sentuh) tidak hilang.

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
    # Penanda perbaikan v4.3/v4.4 tidak boleh hilang diam-diam.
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
        ("index tombol Home", 'id="btn-float-home"' in idx),
        ("index tombol Atas", 'id="btn-float-top"' in idx),
        ("app handler Home", "goHomeFloat" in app),
        ("app handler Atas", "scrollTopFloat" in app),
    ]
    for nama, ok in wajib:
        if not ok:
            masalah.append(f"Penanda v4.3/v4.4 hilang: {nama}")
    catatan.append("Penanda v4.3/v4.4 diperiksa: cuaca live, anti-overscroll, Home/Atas, anti-regresi gulir.")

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
