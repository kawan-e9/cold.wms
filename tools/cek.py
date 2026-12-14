#!/usr/bin/env python3
"""Gerbang pra-push Cold WMS (Python murni, hanya stdlib).

Jalankan sebelum push / build APK:

    python3 tools/cek.py

Pemeriksaan:
  1. Berkas inti ada (index.html, style.css, app.js, scanner.js, sky.js, sw.js,
     manifest.json) dan index.html memuatnya dengan urutan yang benar.
  2. Sintaks JavaScript app.js, scanner.js, sky.js, sw.js lewat `node --check`
     (dilewati dengan catatan bila node tidak ada).
  3. Keseimbangan tag <div> dan <section> di index.html.
  4. Semua handler WMS.* yang dipanggil dari HTML/template terdefinisi
     di app.js.
  5. Semua id elemen yang dirujuk JavaScript benar-benar ada
     (rujukan awalan dinamis seperti "sh-tot-" + kunci diterima bila ada
     id hasil generate dengan awalan itu).
  6. Semua aset yang didaftarkan sw.js benar-benar ada di repo.
  7. Tidak ada id statis ganda di index.html.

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
    for nama in ("index.html", "style.css", "app.js", "scanner.js", "sky.js", "sw.js", "manifest.json"):
        if not (ROOT / nama).is_file():
            masalah.append(f"Berkas inti tidak ada: {nama}")
    for rujukan in ('href="./style.css"', 'src="./app.js"', 'src="./scanner.js"', 'src="./sky.js"',
                    "https://cdn.tailwindcss.com"):
        if rujukan not in idx:
            masalah.append(f"index.html tidak memuat: {rujukan}")
    pos_app = idx.find('src="./app.js"')
    pos_scan = idx.find('src="./scanner.js"')
    pos_sky = idx.find('src="./sky.js"')
    if -1 not in (pos_app, pos_scan, pos_sky) and not (pos_app < pos_scan < pos_sky):
        masalah.append("Urutan script salah: harus app.js -> scanner.js -> sky.js")
    if "<style" in idx:
        masalah.append("index.html masih memuat blok <style> inline; CSS harus di style.css")


def cek_sintaks_js():
    node = shutil.which("node")
    if not node:
        catatan.append("node tidak ditemukan; pemeriksaan sintaks JS dilewati.")
        return
    for nama in ("app.js", "scanner.js", "sky.js", "sw.js"):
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


def cek_handler_wms(idx, app, sky, scanner=""):
    awal = app.find("window.WMS = {")
    if awal == -1:
        masalah.append("window.WMS tidak ditemukan di app.js")
        return
    blok = app[awal:]
    terdefinisi = set(re.findall(r"^ {8}([A-Za-z_$][\w$]*):", blok, re.M))
    terdefinisi |= set(re.findall(r"window\.WMS\.([A-Za-z_$][\w$]*)\s*=", app + scanner))
    terpakai = set(re.findall(r"WMS\.([A-Za-z_$][\w$]*)", idx + app + sky + scanner))
    hilang = sorted(terpakai - terdefinisi)
    for nama in hilang:
        masalah.append(f"Handler WMS.{nama} dipanggil tetapi tidak terdefinisi di app.js")
    catatan.append(
        f"Handler WMS: {len(terpakai)} terpakai, {len(terdefinisi)} terdefinisi, "
        f"{len(hilang)} hilang.")


def cek_id(idx, app, sky, scanner=""):
    semua = idx + app + sky + scanner
    terdefinisi = set(re.findall(r'id="([^"]+)"', semua))
    terdefinisi |= set(re.findall(r"id='([^']+)'", semua))
    terdefinisi |= set(re.findall(r'\.id\s*=\s*"([^"]+)"', app + sky + scanner))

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
        dirujuk |= set(re.findall(pola, app + sky + scanner))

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


def main():
    idx = baca("index.html")
    app = baca("app.js")
    sky = baca("sky.js")
    scanner = baca("scanner.js")
    sw = baca("sw.js")

    cek_berkas_dan_urutan(idx)
    cek_sintaks_js()
    cek_keseimbangan_tag(idx)
    cek_handler_wms(idx, app, sky, scanner)
    cek_id(idx, app, sky, scanner)
    cek_aset_sw(sw)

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
