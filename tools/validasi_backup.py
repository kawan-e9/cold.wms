#!/usr/bin/env python3
"""Validator backup JSON Cold WMS (Python murni, hanya stdlib).

    python3 tools/validasi_backup.py <file-backup.json>

Memvalidasi sesuai docs/KONTRAK-DATA.md: struktur state/days, tanggal
kalender sah, rooms K1-K6 opening/inbound bilangan bulat >= 0,
shiftSheet, item pending/completed/cancelled (pallets bulat 0-10000,
roomSplits maks. 12), stockLogs, dan menolak file yang masih membawa
API key/token. Hal mencurigakan tapi sah (stok negatif hasil hitung,
total tidak cocok jumlah kamar, id ganda) dilaporkan sebagai peringatan.

Keluar 0 bila sah, 1 bila tidak sah.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from cold_data import baca_backup, validasi  # noqa: E402


def main(argv):
    if len(argv) != 2:
        print("Pakai: python3 tools/validasi_backup.py <file-backup.json>")
        return 1
    state, pesan = baca_backup(argv[1])
    if pesan:
        print(f"=== Validasi backup Cold WMS: {argv[1]} ===")
        print(f"  GAGAL  {pesan}")
        print("\nHasil: TIDAK SAH.")
        return 1
    error, peringatan = validasi(state)
    print(f"=== Validasi backup Cold WMS: {argv[1]} ===")
    days = state.get("days") if isinstance(state, dict) else None
    if isinstance(days, dict) and days:
        tanggal = sorted(days)
        print(f"  Isi: {len(days)} hari ({tanggal[0]} s.d. {tanggal[-1]}), "
              f"tanggal aktif {state.get('date')}.")
    for p in peringatan:
        print(f"  PERINGATAN  {p}")
    for e in error:
        print(f"  GAGAL  {e}")
    if error:
        print(f"\nHasil: TIDAK SAH — {len(error)} error, "
              f"{len(peringatan)} peringatan. Jangan impor file ini.")
        return 1
    print(f"\nHasil: SAH — 0 error, {len(peringatan)} peringatan.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
