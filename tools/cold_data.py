#!/usr/bin/env python3
"""Modul bersama alat Python Cold WMS: validasi backup + perhitungan hari.

Dipakai tools/validasi_backup.py dan tools/laporan.py. Hanya stdlib.
Skema mengikuti docs/KONTRAK-DATA.md; rumus mengikuti calcSummary()
di app.js persis, termasuk semantik Number(...) || 0 dan alokasi
roomSplits (sah hanya bila minimal 2 entri).
"""

import json
import math
import re
from datetime import date
from pathlib import Path

ROOM_IDS = ("1", "2", "3", "4", "5", "6")
SHIFT_KEYS = ("nightProd", "dayProd", "coldOut", "chillerStock", "anteroomStock")
LIST_KEYS = ("pending", "completed", "cancelled")
PALLETS_PER_RIT = 18
MAX_PALLETS = 10000

_POLA_TANGGAL = re.compile(r"^\d{4}-\d{2}-\d{2}$")
# Kunci yang tidak boleh membawa nilai di file backup (kontrak §8:
# geminiApiKey dikosongkan saat ekspor). Nilai tidak pernah dicetak.
_POLA_KUNCI_RAHASIA = re.compile(
    r"(api[_-]?key|access[_-]?token|refresh[_-]?token|secret|password|passwd)",
    re.IGNORECASE)
# Bentuk kunci yang dikenal: Google API key, OpenAI-style, GitHub token.
_POLA_NILAI_RAHASIA = re.compile(
    r"^(AIza[0-9A-Za-z_\-]{20,}|sk-[0-9A-Za-z_\-]{20,}|gh[pousr]_[0-9A-Za-z]{20,})$")


def tanggal_sah(k):
    """True bila k string YYYY-MM-DD dan tanggal kalender nyata."""
    if not isinstance(k, str) or not _POLA_TANGGAL.match(k):
        return False
    try:
        date(int(k[0:4]), int(k[5:7]), int(k[8:10]))
    except ValueError:
        return False
    return True


def angka_js(v):
    """Semantik Number(v) || 0 di app.js untuk nilai JSON yang wajar."""
    if isinstance(v, bool):
        return 1.0 if v else 0.0
    if isinstance(v, (int, float)):
        return float(v) if math.isfinite(v) else 0.0
    if isinstance(v, str):
        s = v.strip()
        if not s:
            return 0.0
        try:
            n = float(s)
        except ValueError:
            return 0.0
        return n if math.isfinite(n) else 0.0
    return 0.0


def _bulat(v):
    """Nilai int bila v bilangan bulat (int atau string angka bulat), else None."""
    if isinstance(v, bool):
        return None
    if isinstance(v, int):
        return v
    if isinstance(v, float) and math.isfinite(v) and v.is_integer():
        return int(v)
    if isinstance(v, str) and re.fullmatch(r"[+-]?\d+", v.strip()):
        return int(v.strip())
    return None


def _objek(v):
    return isinstance(v, dict)


# ---------------------------------------------------------------- validasi

def _cek_rahasia(node, lokasi, error):
    if _objek(node):
        for kunci, nilai in node.items():
            loc = f"{lokasi}.{kunci}" if lokasi else str(kunci)
            if (isinstance(nilai, str) and nilai.strip()
                    and _POLA_KUNCI_RAHASIA.search(str(kunci))):
                error.append(
                    f"{loc}: berisi nilai rahasia (API key/token). "
                    "Backup yang sah mengosongkan kunci ini (kontrak §8); "
                    "hapus nilainya dan anggap kunci itu bocor, buat kunci baru.")
            else:
                _cek_rahasia(nilai, loc, error)
    elif isinstance(node, list):
        for i, nilai in enumerate(node):
            _cek_rahasia(nilai, f"{lokasi}[{i}]", error)
    elif isinstance(node, str) and _POLA_NILAI_RAHASIA.match(node.strip()):
        error.append(
            f"{lokasi}: berisi nilai berbentuk API key/token. "
            "Hapus dari backup dan anggap kunci itu bocor, buat kunci baru.")


def _cek_palet(v, lokasi, error, wajib=True):
    if v is None or v == "":
        if wajib:
            error.append(f"{lokasi}: pallets kosong, wajib bilangan bulat 0-{MAX_PALLETS}.")
        return
    n = _bulat(v)
    if n is None:
        error.append(f"{lokasi}: pallets {v!r} bukan bilangan bulat.")
    elif n < 0 or n > MAX_PALLETS:
        error.append(f"{lokasi}: pallets {n} di luar rentang 0-{MAX_PALLETS}.")


def _cek_item(item, lokasi, error, peringatan):
    if not _objek(item):
        error.append(f"{lokasi}: item rit harus objek.")
        return
    _cek_palet(item.get("pallets"), lokasi, error, wajib=False)
    room = item.get("room")
    if room is not None and str(room) not in ROOM_IDS + ("other", "unset"):
        peringatan.append(
            f"{lokasi}: room {room!r} tidak dikenal; aplikasi menghitungnya "
            "sebagai 'unset' (belum ditentukan).")
    splits = item.get("roomSplits")
    if splits is None:
        return
    if not isinstance(splits, list):
        error.append(f"{lokasi}.roomSplits: harus array.")
        return
    if len(splits) > 12:
        error.append(f"{lokasi}.roomSplits: {len(splits)} entri, maks. 12.")
    if len(splits) == 1:
        peringatan.append(
            f"{lokasi}.roomSplits: hanya 1 entri, aplikasi mengabaikannya "
            "dan memakai room+pallets tunggal (kontrak §4.2).")
    total_split = 0
    for j, sp in enumerate(splits):
        loc = f"{lokasi}.roomSplits[{j}]"
        if not _objek(sp):
            error.append(f"{loc}: entri split harus objek.")
            continue
        _cek_palet(sp.get("pallets"), loc, error)
        n = _bulat(sp.get("pallets"))
        if n is not None:
            total_split += n
        if sp.get("room") is not None and str(sp["room"]) not in ROOM_IDS + ("other", "unset"):
            peringatan.append(
                f"{loc}: room {sp['room']!r} tidak dikenal; dihitung sebagai 'unset'.")
    pallets = _bulat(item.get("pallets"))
    if len(splits) >= 2 and pallets is not None and total_split != pallets:
        peringatan.append(
            f"{lokasi}: total roomSplits {total_split} P tidak sama dengan "
            f"pallets {pallets} P; aplikasi memakai total split.")


def _cek_hari(tgl, hari, error, peringatan):
    loc = f'days["{tgl}"]'
    if not _objek(hari):
        error.append(f"{loc}: hari harus objek.")
        return
    if hari.get("date") is not None and hari["date"] != tgl:
        peringatan.append(
            f'{loc}.date: "{hari["date"]}" tidak sama dengan kunci tanggalnya.')
    rooms = hari.get("rooms")
    if not _objek(rooms):
        error.append(f"{loc}.rooms: hilang atau bukan objek; wajib ada K1-K6.")
    else:
        for r in ROOM_IDS:
            rm = rooms.get(r)
            if not _objek(rm):
                error.append(f'{loc}.rooms["{r}"]: kamar K{r} hilang atau bukan objek.')
                continue
            for field in ("opening", "inbound"):
                v = rm.get(field)
                n = _bulat(v)
                if n is None:
                    error.append(
                        f'{loc}.rooms["{r}"].{field}: {v!r} bukan bilangan bulat.')
                elif n < 0:
                    error.append(
                        f'{loc}.rooms["{r}"].{field}: {n} negatif, wajib >= 0.')
        for kunci in rooms:
            if str(kunci) not in ROOM_IDS:
                peringatan.append(f'{loc}.rooms["{kunci}"]: kamar tidak dikenal, diabaikan aplikasi.')
    for kunci in LIST_KEYS:
        daftar = hari.get(kunci)
        if daftar is None:
            if kunci in ("pending", "completed"):
                error.append(f"{loc}.{kunci}: hilang; wajib array (boleh kosong).")
            continue
        if not isinstance(daftar, list):
            error.append(f"{loc}.{kunci}: harus array.")
            continue
        ids = [it.get("id") for it in daftar if _objek(it) and it.get("id")]
        ganda = sorted({i for i in ids if ids.count(i) > 1})
        for i in ganda:
            peringatan.append(f"{loc}.{kunci}: id ganda {i!r}.")
        for j, item in enumerate(daftar):
            _cek_item(item, f"{loc}.{kunci}[{j}]", error, peringatan)
    logs = hari.get("stockLogs")
    if logs is not None:
        if not isinstance(logs, list):
            error.append(f"{loc}.stockLogs: harus array.")
        else:
            for j, lg in enumerate(logs):
                lloc = f"{loc}.stockLogs[{j}]"
                if not _objek(lg):
                    error.append(f"{lloc}: log stok harus objek.")
                    continue
                if _bulat(lg.get("delta")) is None and lg.get("delta") not in (None, ""):
                    error.append(f"{lloc}.delta: {lg.get('delta')!r} bukan bilangan bulat.")
                if lg.get("room") is not None and str(lg["room"]) not in ROOM_IDS:
                    peringatan.append(
                        f"{lloc}.room: {lg['room']!r} bukan K1-K6; delta tidak masuk kamar mana pun.")
    sheet = hari.get("shiftSheet")
    if sheet is not None:
        if not _objek(sheet):
            error.append(f"{loc}.shiftSheet: harus objek.")
        else:
            for kunci in SHIFT_KEYS:
                pair = sheet.get(kunci)
                if pair is None:
                    continue
                if not _objek(pair):
                    error.append(f"{loc}.shiftSheet.{kunci}: harus objek blue/white.")
                    continue
                for warna in ("blue", "white"):
                    v = pair.get(warna)
                    if v is not None and v != "" and _bulat(v) is None:
                        error.append(
                            f"{loc}.shiftSheet.{kunci}.{warna}: {v!r} bukan bilangan bulat.")
    foto = hari.get("photoReport")
    if _objek(foto):
        for field, total_field in (("inbound", "inboundTotal"),
                                   ("outbound", "outboundTotal")):
            per_kamar = foto.get(field)
            total = _bulat(foto.get(total_field))
            if _objek(per_kamar) and total is not None:
                jumlah = sum(angka_js(per_kamar.get(r)) for r in ROOM_IDS)
                if jumlah != total:
                    peringatan.append(
                        f"{loc}.photoReport.{total_field}: {total} P tidak cocok "
                        f"jumlah per kamar {jumlah:g} P.")


def validasi(state):
    """Kembalikan (error, peringatan): daftar pesan Bahasa Indonesia."""
    error, peringatan = [], []
    if not _objek(state):
        return ["state: isi backup harus objek JSON, bukan array/nilai tunggal."], []
    _cek_rahasia(state, "", error)
    if not tanggal_sah(state.get("date")):
        error.append(f'date: {state.get("date")!r} bukan tanggal kalender sah YYYY-MM-DD.')
    days = state.get("days")
    if not _objek(days):
        error.append("days: hilang atau bukan objek tanggal -> hari.")
        return error, peringatan
    if not days:
        error.append("days: kosong; backup wajib memuat minimal satu hari.")
    for tgl in sorted(days, key=str):
        if not tanggal_sah(tgl):
            error.append(f'days["{tgl}"]: kunci bukan tanggal kalender sah.')
            continue
        _cek_hari(tgl, days[tgl], error, peringatan)
    if tanggal_sah(state.get("date")) and state["date"] not in days:
        peringatan.append(
            f'date: tanggal aktif {state["date"]} tidak ada di days; '
            "aplikasi akan membuat hari baru dari carryover.")
    archives = state.get("archives")
    if archives is not None and not isinstance(archives, list):
        error.append("archives: harus array.")
    elif isinstance(archives, list):
        for j, arch in enumerate(archives):
            if not _objek(arch):
                error.append(f"archives[{j}]: arsip harus objek.")
                continue
            tgl = arch.get("date")
            if tgl is not None and not tanggal_sah(tgl):
                error.append(f"archives[{j}].date: {tgl!r} bukan tanggal sah.")
            elif tgl in days and _objek(days[tgl]) and _objek(days[tgl].get("rooms")):
                ringkas = hitung_hari(days[tgl])
                for field, nilai in (("opening", ringkas["totalOpening"]),
                                     ("inbound", ringkas["totalInbound"]),
                                     ("outbound", ringkas["totalAllOut"]),
                                     ("closing", ringkas["totalClosing"])):
                    tercatat = _bulat(arch.get(field))
                    if tercatat is not None and tercatat != nilai:
                        peringatan.append(
                            f"archives[{j}] ({tgl}).{field}: tercatat {tercatat} P, "
                            f"hitung ulang dari data hari {nilai:g} P.")
    # Peringatan hasil hitung: stok negatif dan produksi vs inbound kamar.
    for tgl in sorted(days, key=str):
        hari = days[tgl]
        if not tanggal_sah(tgl) or not _objek(hari) or not _objek(hari.get("rooms")):
            continue
        ringkas = hitung_hari(hari)
        for r in ROOM_IDS:
            sisa = ringkas["roomStats"][r]["closeP"]
            if sisa < 0:
                peringatan.append(
                    f'days["{tgl}"] K{r}: sisa hasil hitung negatif {sisa:g} P.')
        if ringkas["totalClosing"] < 0:
            peringatan.append(
                f'days["{tgl}"]: Sisa Fisik hasil hitung negatif '
                f'{ringkas["totalClosing"]:g} P.')
        if ringkas["roomInboundSum"] > ringkas["shiftProdTotal"] > 0:
            peringatan.append(
                f'days["{tgl}"]: inbound per kamar {ringkas["roomInboundSum"]:g} P '
                f'melebihi produksi shift {ringkas["shiftProdTotal"]:g} P.')
    return error, peringatan


# ---------------------------------------------------------------- perhitungan

def alokasi_item(item):
    """Sama dengan getItemAllocations() di app.js."""
    splits = item.get("roomSplits") if _objek(item) else None
    if isinstance(splits, list) and len(splits) >= 2:
        return [(str(sp.get("room") or "3") if _objek(sp) else "3",
                 max(0.0, angka_js(sp.get("pallets") if _objek(sp) else 0)))
                for sp in splits]
    room = item.get("room") if _objek(item) else None
    return [(str(room or "unset"),
             max(0.0, angka_js(item.get("pallets") if _objek(item) else 0)))]


def total_palet_item(item):
    return sum(p for _, p in alokasi_item(item))


def hitung_hari(hari):
    """Sama dengan calcSummary() di app.js (kontrak §9)."""
    hari = hari if _objek(hari) else {}
    sheet = hari.get("shiftSheet") if _objek(hari.get("shiftSheet")) else {}

    def pasangan(kunci, warna):
        pair = sheet.get(kunci)
        return angka_js(pair.get(warna)) if _objek(pair) else 0.0

    night_blue, night_white = pasangan("nightProd", "blue"), pasangan("nightProd", "white")
    day_blue, day_white = pasangan("dayProd", "blue"), pasangan("dayProd", "white")
    night_total = night_blue + night_white
    day_total = day_blue + day_white
    shift_prod_total = night_total + day_total
    shift_cold_out = pasangan("coldOut", "blue") + pasangan("coldOut", "white")

    room_out = {r: 0.0 for r in ROOM_IDS}
    other_out = unset_out = 0.0
    for item in hari.get("completed") or []:
        for room, pallets in alokasi_item(item):
            if room in ROOM_IDS:
                room_out[room] += pallets
            elif room == "other":
                other_out += pallets
            else:
                unset_out += pallets

    room_stats = {}
    total_opening = room_inbound = total_room_out = total_adj = sum_close = 0.0
    logs = hari.get("stockLogs") or []
    for r in ROOM_IDS:
        rm = (hari.get("rooms") or {}).get(r)
        open_p = angka_js(rm.get("opening")) if _objek(rm) else 0.0
        in_p = angka_js(rm.get("inbound")) if _objek(rm) else 0.0
        adj_p = sum(angka_js(lg.get("delta")) for lg in logs
                    if _objek(lg) and str(lg.get("room")) == r)
        close_p = open_p + in_p - room_out[r] + adj_p
        room_stats[r] = {"openP": open_p, "inP": in_p, "outP": room_out[r],
                         "adjP": adj_p, "closeP": close_p}
        total_opening += open_p
        room_inbound += in_p
        total_room_out += room_out[r]
        total_adj += adj_p
        sum_close += close_p

    unallocated = max(0.0, shift_prod_total - room_inbound)
    dispatch_all_out = total_room_out + other_out + unset_out
    effective_closing = (sum_close + unallocated - unset_out - other_out
                         - max(0.0, shift_cold_out - dispatch_all_out))
    return {
        "roomStats": room_stats,
        "totalOpening": total_opening,
        "roomInboundSum": room_inbound,
        "nightProdTotal": night_total,
        "nightBlue": night_blue, "nightWhite": night_white,
        "dayProdTotal": day_total,
        "dayBlue": day_blue, "dayWhite": day_white,
        "shiftProdTotal": shift_prod_total,
        "shiftColdOutTotal": shift_cold_out,
        "unallocatedShiftIn": unallocated,
        "totalInbound": room_inbound + unallocated,
        "totalRoomOut": total_room_out,
        "totalAdjSum": total_adj,
        "otherOut": other_out,
        "unsetOut": unset_out,
        "dispatchAllOut": dispatch_all_out,
        "totalAllOut": max(dispatch_all_out, shift_cold_out),
        "totalClosing": effective_closing,
    }


def baca_backup(path):
    """Baca file JSON; kembalikan (state, pesan_error_baca)."""
    p = Path(path)
    if not p.is_file():
        return None, f"Berkas tidak ditemukan: {path}"
    try:
        return json.loads(p.read_text(encoding="utf-8")), None
    except (OSError, UnicodeDecodeError) as e:
        return None, f"Berkas tidak bisa dibaca: {e}"
    except json.JSONDecodeError as e:
        return None, f"JSON rusak di baris {e.lineno} kolom {e.colno}: {e.msg}"


def fmt(n):
    """Angka palet rapi: 982 bukan 982.0."""
    return f"{n:g}" if isinstance(n, float) else str(n)
