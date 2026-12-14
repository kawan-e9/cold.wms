#!/usr/bin/env python3
"""Laporan rekap Cold WMS dari file backup JSON (Python murni, stdlib).

    python3 tools/laporan.py <file-backup.json> [--csv keluaran.csv]

Backup divalidasi dulu (aturan sama dengan tools/validasi_backup.py);
file tidak sah ditolak. Angka memakai rumus kontrak §9 yang sama dengan
calcSummary() di app.js: Sisa Fisik termasuk other/unset, produksi
belum teralokasi, dan selisih coldOut.

Isi laporan: rekap per hari (stok awal, inbound, outbound selesai per
kamar termasuk other/unset, produksi malam/siang, Sisa Fisik), center
tujuan terbanyak, tren 7 dan 30 hari terakhir, kamar tersibuk.
--csv menulis satu baris per hari ke file CSV.
"""

import csv
import sys
from collections import Counter
from datetime import date, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from cold_data import (  # noqa: E402
    ROOM_IDS, baca_backup, fmt, hitung_hari, total_palet_item, validasi)

KOLOM_CSV = (["tanggal", "stok_awal", "inbound_kamar", "produksi_malam",
              "produksi_siang", "produksi_belum_teralokasi", "inbound_efektif"]
             + [f"out_k{r}" for r in ROOM_IDS]
             + ["out_other", "out_unset", "outbound_total", "koreksi",
                "sisa_fisik", "rit_selesai", "rit_antre"])


def baris_hari(tgl, hari):
    s = hitung_hari(hari)
    return {
        "tanggal": tgl,
        "stok_awal": s["totalOpening"],
        "inbound_kamar": s["roomInboundSum"],
        "produksi_malam": s["nightProdTotal"],
        "produksi_siang": s["dayProdTotal"],
        "produksi_belum_teralokasi": s["unallocatedShiftIn"],
        "inbound_efektif": s["totalInbound"],
        **{f"out_k{r}": s["roomStats"][r]["outP"] for r in ROOM_IDS},
        "out_other": s["otherOut"],
        "out_unset": s["unsetOut"],
        "outbound_total": s["totalAllOut"],
        "koreksi": s["totalAdjSum"],
        "sisa_fisik": s["totalClosing"],
        "rit_selesai": len(hari.get("completed") or []),
        "rit_antre": len(hari.get("pending") or []),
        "_ringkas": s,
    }


def cetak_rekap(baris):
    print("\n-- Rekap per hari (P = palet) --")
    kepala = (f"{'Tanggal':<11}{'Awal':>6}{'Masuk':>7}{'Keluar':>8}"
              f"{'Sisa Fisik':>11}  Out per kamar K1..K6 / other / unset")
    print(kepala)
    for b in baris:
        per_kamar = "/".join(fmt(b[f"out_k{r}"]) for r in ROOM_IDS)
        print(f"{b['tanggal']:<11}{fmt(b['stok_awal']):>6}"
              f"{fmt(b['inbound_efektif']):>7}{fmt(b['outbound_total']):>8}"
              f"{fmt(b['sisa_fisik']):>11}  {per_kamar} / "
              f"{fmt(b['out_other'])} / {fmt(b['out_unset'])}")
    print("\n-- Produksi shift per hari (청 biru / 백 putih) --")
    for b in baris:
        s = b["_ringkas"]
        print(f"{b['tanggal']}  malam {fmt(s['nightProdTotal'])} P "
              f"(청 {fmt(s['nightBlue'])} / 백 {fmt(s['nightWhite'])}) · "
              f"siang {fmt(s['dayProdTotal'])} P "
              f"(청 {fmt(s['dayBlue'])} / 백 {fmt(s['dayWhite'])}) · "
              f"belum teralokasi ke kamar {fmt(s['unallocatedShiftIn'])} P")


def cetak_center(state):
    palet, rit = Counter(), Counter()
    for hari in state["days"].values():
        for item in hari.get("completed") or []:
            center = str(item.get("center") or "(tanpa center)")
            palet[center] += total_palet_item(item)
            rit[center] += 1
    print("\n-- Center tujuan terbanyak (rit selesai) --")
    if not palet:
        print("  Belum ada rit selesai.")
        return
    for center, total in palet.most_common(10):
        print(f"  {center}: {fmt(total)} P · {rit[center]} rit")


def cetak_tren(baris):
    print("\n-- Tren --")
    if not baris:
        print("  Tidak ada hari.")
        return
    akhir = date.fromisoformat(baris[-1]["tanggal"])
    for rentang in (7, 30):
        mulai = akhir - timedelta(days=rentang - 1)
        jendela = [b for b in baris if date.fromisoformat(b["tanggal"]) >= mulai]
        masuk = sum(b["inbound_efektif"] for b in jendela)
        keluar = sum(b["outbound_total"] for b in jendela)
        print(f"  {rentang} hari terakhir ({mulai} s.d. {akhir}, "
              f"{len(jendela)} hari berdata): masuk {fmt(masuk)} P "
              f"(rata-rata {masuk / len(jendela):.1f} P/hari), "
              f"keluar {fmt(keluar)} P "
              f"(rata-rata {keluar / len(jendela):.1f} P/hari), "
              f"Sisa Fisik {fmt(jendela[0]['sisa_fisik'])} -> "
              f"{fmt(jendela[-1]['sisa_fisik'])} P.")


def cetak_kamar_tersibuk(baris):
    total = {f"K{r}": sum(b[f"out_k{r}"] for b in baris) for r in ROOM_IDS}
    total["other"] = sum(b["out_other"] for b in baris)
    total["unset"] = sum(b["out_unset"] for b in baris)
    urut = sorted(total.items(), key=lambda kv: -kv[1])
    print("\n-- Kamar tersibuk (outbound selesai, semua hari) --")
    for nama, nilai in urut:
        if nilai > 0:
            print(f"  {nama}: {fmt(nilai)} P")
    if urut and urut[0][1] > 0:
        print(f"  Tersibuk: {urut[0][0]} dengan {fmt(urut[0][1])} P.")


def tulis_csv(baris, path):
    with open(path, "w", newline="", encoding="utf-8") as f:
        penulis = csv.DictWriter(f, fieldnames=KOLOM_CSV)
        penulis.writeheader()
        for b in baris:
            penulis.writerow({k: fmt(b[k]) for k in KOLOM_CSV})


def main(argv):
    args = argv[1:]
    csv_path = None
    if "--csv" in args:
        i = args.index("--csv")
        if i + 1 >= len(args):
            print("Pakai: python3 tools/laporan.py <file-backup.json> [--csv keluaran.csv]")
            return 1
        csv_path = args[i + 1]
        args = args[:i] + args[i + 2:]
    if len(args) != 1:
        print("Pakai: python3 tools/laporan.py <file-backup.json> [--csv keluaran.csv]")
        return 1
    state, pesan = baca_backup(args[0])
    if pesan:
        print(f"GAGAL  {pesan}")
        return 1
    error, peringatan = validasi(state)
    if error:
        print(f"Backup tidak sah, laporan dibatalkan ({len(error)} error):")
        for e in error:
            print(f"  GAGAL  {e}")
        print("Jalankan tools/validasi_backup.py untuk rincian lengkap.")
        return 1
    for p in peringatan:
        print(f"PERINGATAN  {p}")
    baris = [baris_hari(tgl, state["days"][tgl]) for tgl in sorted(state["days"])]
    print(f"=== Laporan Cold WMS: {args[0]} ===")
    print(f"{len(baris)} hari berdata, {baris[0]['tanggal']} s.d. "
          f"{baris[-1]['tanggal']}.")
    cetak_rekap(baris)
    cetak_center(state)
    cetak_tren(baris)
    cetak_kamar_tersibuk(baris)
    if csv_path:
        tulis_csv(baris, csv_path)
        print(f"\nCSV ditulis: {csv_path} ({len(baris)} baris hari).")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
