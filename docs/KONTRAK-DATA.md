# Kontrak Data Cold WMS

Dokumen ini adalah kontrak format data Cold WMS (`id.cold.wms`) setelah
Fase 1 modularisasi. Isinya mendokumentasikan format yang **sudah berjalan**
di `app.js`; modularisasi tidak mengubah format apa pun. Setiap perubahan
format di masa depan wajib memperbarui dokumen ini dan menjaga kompatibilitas
dengan data lama di HP pengguna.

## 1. Penyimpanan

| Hal | Nilai |
| --- | --- |
| Kunci localStorage utama | `icefoodenvine_html_wms_v40_splitroom` |
| Kunci cadangan data rusak | `icefoodenvine_html_wms_v40_splitroom_corrupt_backup` |
| Isi | Satu objek JSON `state` (lihat §2), ditulis utuh setiap perubahan |
| Tanggal operasional | Tanggal lokal perangkat, format `YYYY-MM-DD`, dihitung ulang saat dipakai (bukan dibekukan saat aplikasi dibuka) |

Perilaku kegagalan:

- Bila isi localStorage tidak lolos validasi struktur (§7), salinan mentahnya
  disimpan ke kunci cadangan data rusak, aplikasi mulai dari baseline, dan
  pengguna diberi peringatan. Data lama tidak ditimpa diam-diam.
- Bila penyimpanan penuh, pengguna diberi peringatan bahwa data **tidak**
  tersimpan (maksimal satu peringatan per menit).

## 2. Skema `state` (tingkat atas)

```jsonc
{
  "date": "2026-12-15",              // tanggal operasional aktif, YYYY-MM-DD
  "otherLabel": "Lainnya",           // label kustom kamar "other"
  "stokLangsungMode": true,          // boolean
  "fleetMaster": [ /* §5 */ ],
  "kakaoMapDict": {                  // kamus rute KakaoMap per nama center
    "곤지암": { "query": "쿠팡 곤지암1센터", "url": "" }
  },
  "facilityConfig": {
    "lowStockThreshold": 50          // ambang peringatan stok menipis (P)
  },
  "days": {                          // peta tanggal -> objek hari (§3)
    "2026-12-15": { /* hari */ }
  },
  "archives": [ /* §6 */ ],
  "aiDriveConfig": {
    "geminiApiKey": "",              // kunci milik pengguna, hanya lokal;
                                     // dibersihkan dari file backup (§8)
    "geminiModel": "gemini-2.5-flash"
  }
}
```

Catatan:

- `days` adalah objek (bukan array); kuncinya wajib tanggal kalender valid
  `YYYY-MM-DD`.
- Field yang hilang saat memuat data lama diisi nilai bawaan
  (`fleetMaster`, `kakaoMapDict`, `archives`, `facilityConfig`,
  `aiDriveConfig`, `stokLangsungMode`), bukan dianggap rusak.

## 3. Skema hari (`days["YYYY-MM-DD"]`)

```jsonc
{
  "date": "2026-12-15",
  "rooms": {                         // wajib ada; kunci "1".."6" (K1..K6)
    "1": { "opening": 0,   "inbound": 0 },
    "2": { "opening": 0,   "inbound": 0 },
    "3": { "opening": 399, "inbound": 0 },
    "4": { "opening": 392, "inbound": 0 },
    "5": { "opening": 0,   "inbound": 0 },
    "6": { "opening": 0,   "inbound": 0 }
  },
  "shiftSheet": {                    // lembar shift 청/백 (§3.1)
    "nightProd":    { "blue": "", "white": "" },
    "dayProd":      { "blue": "", "white": "" },
    "coldOut":      { "blue": "", "white": "" },
    "chillerStock": { "blue": "", "white": "" },
    "anteroomStock":{ "blue": "", "white": "" }
  },
  "pending":   [ /* item rit, §4 */ ],
  "completed": [ /* item rit, §4 */ ],
  "cancelled": [ /* item rit, §4 */ ],
  "stockLogs": [ /* §3.2 */ ],
  "verification": {
    "worker": "리즈키",
    "supervisor": "과장님 / 이주용",
    "status": "Draft",               // atau "Terverifikasi / Tutup Hari"
    "note": ""
  },
  "openingManuallySet": true,        // opsional; true bila stok awal
                                     // ditetapkan manual (carryover tidak
                                     // menimpanya)
  "photoReport": { /* opsional, §3.3 */ }
}
```

### 3.1 `shiftSheet`

Lima baris tetap, masing-masing pasangan `blue` (청) dan `white` (백):

| Kunci | Arti |
| --- | --- |
| `nightProd` | Produksi malam (야간 생산) |
| `dayProd` | Produksi siang (주간 생산) |
| `coldOut` | Keluar cold-storage (냉동 출고) |
| `chillerStock` | Stok chiller (냉장 재고) |
| `anteroomStock` | Stok ruang depan (전실재고) |

Nilai boleh string angka (`"72"`), angka (`72`), atau string kosong `""`
(belum diisi). Semua pembacaan melewati `Number(...) || 0`.

### 3.2 `stockLogs` (mutasi manual)

```jsonc
{
  "id": "lg-...",        // unik, lihat §4.1
  "time": "14:05",       // HH:MM lokal saat dicatat
  "kind": "koreksi",     // "koreksi" | "ibgo" | jenis lain dari fitur asal
  "room": "3",           // "1".."6"
  "delta": -6,           // perubahan stok kamar tsb (P); boleh negatif;
                         // 0 untuk catatan informatif (mis. 입고 via AI)
  "label": "[실사 조정] Kamar 3 (-6 P)"
}
```

Urutan: terbaru di depan (`unshift`). `delta` ikut perhitungan sisa fisik
kamar (§9). Transfer antar kamar dicatat sebagai sepasang log `+qty` di
kamar tujuan dan `-qty` di kamar asal.

### 3.3 `photoReport` (hasil Foto Laporan)

Ditulis saat foto laporan harian (일일 업무 보고) diterapkan:

```jsonc
{
  "importedAt": "2026-12-15T09:00:00.000Z",   // ISO 8601 UTC
  "inbound":  { "1": 0, "2": 0, "3": 40, "4": 12, "5": 0, "6": 0 },
  "outbound": { "1": 0, "2": 0, "3": 18, "4": 18, "5": 0, "6": 0 },
  "outboundTotal": 54,
  "inboundTotal": 85,
  "centers": { "곤지암": 36, "용인": 18 }      // maks. 50 entri, nama
                                               // maks. 60 karakter
}
```

Aturan penerapan: `inbound` per kamar ditulis ke `rooms[r].inbound` dan
produksi/keluar ditulis ke `shiftSheet`. `outbound` foto **hanya catatan
pembanding** dan tidak mengurangi stok, agar rit yang sudah dicatat manual
tidak terhitung dua kali. Deteksi versi ganda membandingkan `inbound` per
kamar, bukan hanya total.

## 4. Skema item rit (`pending` / `completed` / `cancelled`)

```jsonc
{
  "id": "p-...",              // unik, §4.1
  "schedTime": "07:30",       // "HH:MM" atau "Rutin"
  "actualTime": "07:32",      // "HH:MM" atau "" bila belum jalan
  "center": "곤지암",          // tujuan
  "plate": "경기94아5856",
  "driver": "황철호",
  "phone": "010-5512-5856",
  "room": "3",                // "1".."6" | "other" | "unset"
  "pallets": 18,              // bilangan bulat >= 0
  "roomSplits": [             // opsional; pecah kamar, §4.2
    { "room": "3", "pallets": 12 },
    { "room": "4", "pallets": 6 }
  ],
  "sku": "쿠팡 350",
  "grade": "백색 (Putih)",    // atau "청색 (Biru)"
  "loadType": "출고",          // "출고" | "재고이동" | "P박스회수"
  "issueTag": "Normal",       // "Normal" | "Antre Dok" | "Suhu" |
                              // "Palet" | "Truk Telat"
  "issueRemark": "",
  "rit": "Rit 1",
  "note": ""
}
```

### 4.1 ID

ID dibuat fungsi `uid(prefix)`: `prefix + Date.now() base36 + "-" +
counter base36 + "-" + acak`. Awalan yang dipakai antara lain `p-`
(pending), `c-` (completed), `lg-` (stock log), `f-` (armada),
`arch-YYYY-MM-DD` (arsip). ID lama dari baseline/impor tetap sah apa adanya;
yang penting unik di dalam daftarnya.

### 4.2 Pecah kamar (`roomSplits`)

- Dianggap sah hanya bila array dengan **minimal 2** entri; bila tidak,
  aplikasi memakai `room` + `pallets` tunggal.
- Total palet item = jumlah `roomSplits[].pallets` bila sah.
- Alokasi per kamar mengikuti entri split; `room` pada split boleh
  `"1".."6"`, `"other"`, atau `"unset"`.

## 5. `fleetMaster` (master armada)

```jsonc
{ "id": "f-1", "plate": "경기94아5856", "driver": "황철호",
  "phone": "010-5512-5856", "center": "성남 / 곤지암" }
```

## 6. `archives` (arsip tutup hari)

```jsonc
{
  "id": "arch-2026-12-15",
  "date": "2026-12-15",
  "status": "Terverifikasi / Tutup Hari",
  "opening": 791, "inbound": 85, "outbound": 54, "closing": 822,
  "doneRit": 3, "totalRit": 7,
  "snapshot": { /* salinan utuh objek hari §3 saat ditutup */ }
}
```

Satu arsip per tanggal; menutup hari yang sama lagi meminta konfirmasi
sebelum menimpa arsip lama.

## 7. Validasi saat memuat

Data lokal dianggap sah bila:

- `state` objek (bukan array), `date` tanggal kalender valid;
- `days` objek (bukan array), semua kuncinya tanggal kalender valid;
- setiap hari objek dengan `rooms` objek; `pending`/`completed`/
  `cancelled`/`stockLogs` bila ada harus array.

Tidak sah → jalur cadangan data rusak (§1).

## 8. Format backup JSON

- Ekspor: salinan utuh `state` (JSON rapi, indentasi 2) dengan
  `aiDriveConfig.geminiApiKey` **dikosongkan**. Nama berkas
  `IceFoodEnVine_SafeBackup_<date>.json`.
- Impor: berkas diperlakukan sebagai masukan tidak tepercaya dan divalidasi
  lebih ketat daripada data lokal:
  - `date` dan semua kunci `days` tanggal kalender valid, minimal satu hari;
  - setiap hari punya `rooms` objek dan `pending`/`completed` array
    (`cancelled`/`stockLogs` bila ada harus array);
  - `opening`/`inbound` tiap kamar angka berhingga (boleh kosong);
  - item rit: `pallets` bilangan bulat 0–10.000; `roomSplits` bila ada
    array maks. 12 entri, tiap entri objek dengan `pallets` bulat ≥ 0 dan
    `room` string/angka;
  - `shiftSheet` bila ada: tiap baris pasangan `blue`/`white` angka
    berhingga (boleh kosong).
- Bila validasi gagal atau render setelah impor melempar error, backup
  ditolak dan **data lama dipertahankan utuh**.
- Kunci Gemini yang sudah terpasang di perangkat dipertahankan bila berkas
  backup tidak membawa kunci.

## 9. Aturan bisnis perhitungan

Konstanta: **1 rit = 18 palet** (`PALLETS_PER_RIT`).

Per kamar `r` ∈ K1..K6, untuk satu hari:

```
outP[r]   = jumlah alokasi completed ke kamar r (termasuk roomSplits)
adjP[r]   = jumlah stockLogs.delta untuk kamar r
closeP[r] = rooms[r].opening + rooms[r].inbound - outP[r] + adjP[r]
```

Agregat hari:

```
otherOut          = alokasi completed ke kamar "other"
unsetOut          = alokasi completed ke kamar "unset" (belum ditentukan)
roomInboundSum    = jumlah rooms[r].inbound
shiftProdTotal    = nightProd + dayProd (blue + white)
unallocatedShiftIn = max(0, shiftProdTotal - roomInboundSum)
totalInbound      = roomInboundSum + unallocatedShiftIn
dispatchAllOut    = jumlah outP[r] + otherOut + unsetOut
shiftColdOutTotal = coldOut.blue + coldOut.white
totalAllOut       = max(dispatchAllOut, shiftColdOutTotal)
totalClosing (Sisa Fisik) =
    jumlah closeP[r] + unallocatedShiftIn
    - unsetOut - otherOut
    - max(0, shiftColdOutTotal - dispatchAllOut)
```

Makna aturan:

- Rit selesai dari kamar **Lainnya** (`other`) dan **belum ditentukan**
  (`unset`) tetap mengurangi Sisa Fisik, walaupun tidak mengurangi kamar
  K1–K6 mana pun.
- Produksi shift yang belum teralokasi ke kamar (`unallocatedShiftIn`)
  menambah Sisa Fisik.
- Bila catatan keluar cold-storage (`coldOut`) lebih besar daripada rit
  selesai yang tercatat, selisihnya ikut mengurangi Sisa Fisik; bila lebih
  kecil, yang dipakai adalah rit tercatat. Keduanya tidak dijumlahkan
  (anti hitung ganda).
- Stok negatif **ditampilkan apa adanya** dengan peringatan, tidak
  dijepit diam-diam ke nol pada angka hari berjalan.

### Carryover (stok awal hari berikutnya)

- Stok awal hari baru diambil dari hari aktif terakhir sebelumnya:
  `opening[r] = max(0, closeP[r])` per kamar.
- Catatan jujur: carryover per kamar hanya memakai `closeP[r]`; komponen
  `other`/`unset`/produksi belum teralokasi yang masuk Sisa Fisik **tidak**
  teralokasi ke kamar mana pun, jadi jumlah stok awal besok bisa berbeda
  dari Sisa Fisik hari ini sebesar komponen tersebut.
- Hari yang stok awalnya ditetapkan manual (`openingManuallySet`) atau yang
  sudah punya gerakan/inbound sendiri tidak ditimpa carryover susulan
  (`cascadeCarryoverFrom`).

## 10. Berkas aplikasi (Fase 1)

| Berkas | Peran |
| --- | --- |
| `index.html` | Struktur halaman saja |
| `style.css` | Seluruh CSS (urutan blok sama seperti semula) |
| `app.js` | Script utama; mendefinisikan `window.WMS` |
| `sky.js` | Langit cuaca, langit panel Input Cepat, jam hidup |
| `sw.js` | Service worker PWA; cache hanya aset sendiri + Tailwind CDN |
| `manifest.json` | Manifest PWA |
| `tools/cek.py` | Gerbang pra-push (Python stdlib) |
| `tools/cold_data.py` | Modul bersama: validasi backup + rumus §9 |
| `tools/validasi_backup.py` | Validator file backup JSON (§11) |
| `tools/laporan.py` | Rekap/tren dari file backup (§11) |
| `tools/contoh_backup.json` | Contoh backup 3 hari untuk uji alat |
| `docs/KONTRAK-DATA.md` | Dokumen ini |

Urutan muat yang wajib dipertahankan: Tailwind CDN → `style.css` di head;
`app.js` → `sky.js` di akhir body. Handler inline di HTML memanggil
`WMS.*`, jadi `app.js` harus termuat sebelum pengguna berinteraksi dan
sebelum `sky.js` (sky tidak bergantung pada WMS, tetapi urutan aslinya
dipertahankan).

## 11. Alat Python Fase 2 (validator & laporan)

Kedua alat hanya memakai stdlib Python, berjalan di komputer (bukan di
HP), dan membaca file backup hasil ekspor aplikasi (§8). Rumus angkanya
sama dengan `calcSummary()` di `app.js` (§9), termasuk `other`/`unset`,
produksi belum teralokasi, dan selisih `coldOut`.

### Validator backup

```
python3 tools/validasi_backup.py <file-backup.json>
```

- Memvalidasi struktur `state`/`days`, tanggal kalender sah,
  `rooms` K1–K6 dengan `opening`/`inbound` bilangan bulat ≥ 0,
  `shiftSheet`, item `pending`/`completed`/`cancelled` (`pallets` bulat
  0–10.000, `roomSplits` maks. 12 entri), dan `stockLogs`.
- Menolak file yang masih membawa API key/token (mis.
  `aiDriveConfig.geminiApiKey` tidak kosong): backup sah selalu
  mengosongkannya (§8). Nilai rahasia tidak pernah dicetak; kunci yang
  terlanjur ada di file harus dianggap bocor dan diganti baru.
- Hal mencurigakan tapi sah dilaporkan sebagai **peringatan**, bukan
  penolakan: sisa kamar/Sisa Fisik negatif hasil hitung, total
  `photoReport`/`archives` tidak cocok jumlah per kamar/hitung ulang,
  id ganda, `room` tidak dikenal (dihitung aplikasi sebagai `unset`),
  `roomSplits` 1 entri (diabaikan aplikasi).
- Keluar dengan kode 0 bila sah, 1 bila tidak sah. Validator ini lebih
  ketat daripada impor di aplikasi pada satu titik: keenam kamar wajib
  ada dengan angka bulat, sedangkan aplikasi menoleransi kamar hilang
  atau kosong. File yang lolos validator pasti lolos impor aplikasi;
  sebaliknya belum tentu.

### Laporan rekap

```
python3 tools/laporan.py <file-backup.json> [--csv keluaran.csv]
```

- Backup divalidasi dulu dengan aturan yang sama; file tidak sah
  ditolak dan laporan dibatalkan.
- Keluaran terminal: rekap per hari (stok awal, inbound efektif,
  outbound selesai per kamar K1–K6 termasuk `other`/`unset`, Sisa
  Fisik), produksi malam/siang 청/백 per hari, center tujuan terbanyak
  (palet dan rit selesai), tren 7 dan 30 hari terakhir (jendela
  kalender dari tanggal data terakhir; rata-rata per hari berdata),
  dan kamar tersibuk.
- `--csv` menulis satu baris per hari (tanggal, stok awal, inbound,
  produksi, outbound per kamar, koreksi, Sisa Fisik, jumlah rit) untuk
  dibuka di spreadsheet.

### Contoh uji

`tools/contoh_backup.json` adalah contoh buatan 3 hari
(2026-12-10 s.d. 2026-12-12) tanpa data pribadi, untuk mencoba kedua
alat: validator harus menyatakan SAH, dan Sisa Fisik laporannya
982 → 1017 → 1043 P.

## 12. v4.0: penyimpanan, skema, undo, antrean; v4.1–4.2 pintasan CamScanner

- **IndexedDB utama** (`cold-wms-db`, store `kv`, kunci `state`),
  localStorage kunci lama tetap cermin cadangan. Saat pertama jalan,
  data localStorage lama dimigrasikan ke IndexedDB; sesudahnya yang
  `_savedAt`-nya lebih baru yang menang. Bila IndexedDB gagal, aplikasi
  tetap jalan dari localStorage dan penanda di kaki halaman memberi tahu.
- **`state.schemaVersion`** (sekarang 2) dengan `migrateState()`
  berurutan: v1 → v2 menambah `auditTrail` dan `changeQueue` tanpa
  membuang data lama. Impor backup lama juga melewati migrasi yang sama.
- **`auditTrail`**: maks 50 entri `{id, at, time, action, summary, date}`,
  terbaru di depan, tampil 5 terakhir di kaki halaman.
- **`changeQueue`**: antrean perubahan offline maks 200 entri format
  sama, berurutan lama → baru, siap sinkron kelak; jumlahnya tampil kecil
  di kaki halaman. Belum ada pengiriman ke server.
- **Undo satu langkah**: selesai rit, tambah rit, dan koreksi stok
  menyimpan potret state sebelum aksi; tombol Urungkan di kaki halaman
  memulihkannya (audit/antrean tetap dipertahankan dan aksi undo sendiri
  tercatat).
- **Pintasan CamScanner (v4.1)**: pemindai bawaan v4.0 dicabut karena
  hasil di HP tidak optimal. Tombol **Buka CamScanner** di aksi cepat
  membuka aplikasi CamScanner (`com.intsig.camscanner`) lewat intent URL
  berpaket dengan fallback halaman Play Store bila tidak terpasang
  (di WebView APK lewat `AndroidBridge.openExternal`; sejak v4.2
  `MainActivity` membuka launch intent paketnya langsung lewat
  `PackageManager.getLaunchIntentForPackage` — intent implisit
  MAIN/LAUNCHER terbukti gagal resolve di HP walau CamScanner
  terpasang — dan fallback native Play Store hanya dipakai bila
  launch intent-nya null; di Chrome lewat `S.browser_fallback_url`; bukan
  Android langsung ke Play Store). Alur akhir shift: pindai kertas di
  CamScanner, kirim ke KakaoTalk dari sana, lalu hasil pindaiannya
  dipilih lewat **Foto Laporan** seperti semula.

### v4.3: paket kecil hasil audit

- **Versi APK diselaraskan**: APP_VERSION, `AndroidManifest`
  versionCode 34/versionName 4.3, `build-apk.sh`, nama APK hasil, dan
  cache `sw.js` (`cold-wms-v4.3-0`) satu versi. Cacat lama: manifest
  basi 14/2.3 menang atas flag build script, sehingga APK v3.7–v4.2
  terpasang sebagai 14/2.3. `tools/cek.py` kini gagal bila versi atau
  salinan assets APK drift.
- **Cuaca fetch ulang sungguhan** dari Open-Meteo sekitar tiap 10
  menit, saat kembali terlihat bila basi, saat online kembali, dan
  saat label cuaca di kaki halaman diketuk. Cache lama berlabel
  "cache …, belum live". Background tetap samar, tanpa pohon/bukit/
  karakter.
- **Anti-putih overscroll** dan tombol melayang **Home**/**Atas**.
  Home menutup modal/panel tanpa menghapus draft input, kembali ke
  Dispatch hari ini, lalu gulir ke atas.
- Data pengguna, rumus stok, Foto Laporan, tombol Buka CamScanner,
  IndexedDB/undo/audit tidak berubah. Pemindai bawaan tetap dicabut.
- **Pekerjaan berikutnya, belum dikerjakan**: melepas ketergantungan
  Tailwind CDN agar layout offline pertama kali tidak bergantung CDN.

### v4.4: perbaikan gulir mentok di header

- Bug v4.3: halaman tidak bisa digulir ke bawah dengan sentuhan,
  mentok di header, walau `scrollTo` programatik bisa. Akar terbukti
  uji sentuh headless: aturan lama `html,body{overflow-x:hidden}`
  membuat `overflow-y` terhitung `auto` sehingga body menjadi
  kontainer gulir setinggi seluruh isi, lalu
  `overscroll-behavior:none` di body (baru di v4.3) memutus rantai
  gulir sentuh ke viewport.
- Perbaikan berlapis di `style.css`: `overflow-x:clip` +
  `overflow-y:visible` di html/body (clip tidak membuat kontainer
  gulir), `overscroll-behavior:auto` di body sebagai cadangan
  WebView lama yang belum kenal clip, `touch-action:pan-x pan-y`.
  Anti-putih tetap: latar akar gelap, `overscroll-behavior:none`
  di html, langit memanjang melewati tepi bawah.
- Versi sinkron v4.4/versionCode 35; `tools/cek.py` mewajibkan
  penanda anti-regresi gulir ini.

### v4.5: header ikut gulir, tombol Home dibuang

- Bug v4.4: halaman sudah bisa digulir, tetapi header/status atas
  tetap diam di tempat dan menutupi isi karena header memakai class
  Tailwind `sticky top-0`. Class itu dibuang dan `.lg-header`
  ditegaskan `position:static`, sehingga header ikut bergulir hilang
  ke atas bersama isi. Dock navigasi bawah tetap melayang fixed.
- Tombol Home melayang dibuang seluruhnya karena dobel fungsi dengan
  dock navigasi bawah; handler-nya ikut dibuang. Hanya tombol
  kembali ke atas yang dipertahankan, muncul setelah halaman digulir.
- Gulir sentuh, anti-putih overscroll, dan gulir modal dari v4.4
  dipertahankan. Versi sinkron v4.5/versionCode 36; `tools/cek.py`
  menolak header sticky/fixed dan kembalinya tombol Home melayang.

- **App Widget native (v4.5)**: empat varian terdaftar terpisah —
  "Cold WMS — Sisa Truk" (ringkas 2x2), "Cold WMS — Truk Berikutnya"
  (lebar 4x2), "Cold WMS — Antrean Truk" (besar 4x3, daftar 4 truk
  berikutnya), dan "Cold WMS — Stok & Progres" (4x2). Isi utama sisa
  truk/rit belum selesai, jurusan/center truk berikutnya, plat/supir
  (nomor HP tidak diteruskan), estimasi jam datang, Sisa Fisik,
  progres rit, dan tanggal/jam pembaruan. Estimasi diturunkan dari
  `schedTime` antrean hari operasional (jam 상차/jadwal tiba di
  aplikasi), bukan GPS: label "Estimasi ±HH:MM · … lagi" untuk jadwal
  mendatang, "Jadwal HH:MM · lewat …" untuk jadwal lampau, dan
  "Estimasi belum ada" untuk Rutin/tanpa jam. Truk berikutnya dipilih
  dari jadwal paling awal, Rutin paling belakang. Antrean kosong
  menampilkan keadaan selesai. Aplikasi meneruskan payload JSON lewat
  `AndroidBridge.updateWidgetData(json)` setiap dibuka/data berubah
  dan tiap menit selama aplikasi terbuka; native menyimpannya ke
  SharedPreferences `cold_wms_widget` lalu memperbarui semua varian.
  Ketuk widget membuka aplikasi. Belum ada data: widget hanya
  menampilkan petunjuk membuka aplikasi, tanpa angka palsu. Semua
  varian bisa diubah ukurannya horizontal/vertikal.

### v4.6: widget strip kecil + adegan cuaca forklift-truk

- Enam varian App Widget: strip memanjang 4x1, mini 2x1, ringkas
  2x2, lebar 4x2, besar 4x3, stok/progres 4x2. Ukuran awal dan
  minResize varian kecil benar-benar kecil (strip minHeight 40dp,
  mini 110x40dp); varian lama diperkecil minWidth/minResize-nya.
- Background semua varian adegan bitmap native
  (`ColdWmsWidgetScene`): langit mengikuti cuaca dan jam aktual
  Eumseong (cerah, berawan, hujan, salju, kabut, petir, fajar, senja,
  malam; matahari/bulan mengikuti terbit/terbenam), tanah dock, dan
  forklift memuat palet ke truk. Posisi forklift mengikuti progres
  rit hari ini: 0/10 jauh, 5/10 tengah, 10/10 berdekatan dengan
  palet masuk bak + penanda 상차 완료 / Selesai. RemoteViews tidak
  bisa animasi kanvas terus-menerus: bitmap digambar ulang saat data/
  cuaca berubah, tombol refresh diketuk, dan tik hemat 15 menit
  tidak eksak; gerakan kecil antar pembaruan dari parameter frame
  (awan, hujan/salju, garpu, roda, beacon). Bukan animasi 60fps.
- Cuaca widget: payload aplikasi (`sky.js` Open-Meteo) diteruskan
  lewat `weather` di JSON `updateWidgetData`; native juga mengambil
  Open-Meteo sendiri secara hemat bila basi >10 menit. Label jujur
  live/cache + jam ambil, atau "belum terambil".
- Interaksi: ketuk widget/adegan membuka aplikasi ke Dispatch,
  tombol refresh vector drawable menggambar ulang adegan + cuaca.
  Ikon selalu SVG/vektor, tanpa emoticon/emoji (aturan Wahyu);
  `tools/cek.py` memindai web + Java + res dan menolak emoji ikon.
- Isi utama tetap sisa truk dan estimasi jam truk datang, jurusan
  berikutnya, progres rit; nomor HP supir tidak ditampilkan.
  Versi sinkron v4.6/versionCode 37, cache `cold-wms-v4.6-1`.

### v4.6: peta rute Jurusan interaktif

- Tab Jurusan memakai SVG vektor offline dengan proyeksi lon/lat
  equirectangular wilayah ibu kota-Chungcheong, tanpa tile luar.
  Origin 음성3공장 di sekitar Daeso, Eumseong (36,9685, 127,5417);
  simpul tujuan memakai titik wilayah/center perkiraan dari kamus
  koordinat di `app.js`, bukan alamat gerbang gudang persis.
  Tujuan tak dikenal diberi titik deterministik koridor tengah dan
  detailnya menyebut perkiraan wilayah; KakaoMap tetap rujukan
  pencarian/rute jalan sebenarnya.
- Interaksi: geser mendatar menggeser peta, cubit dan tombol
  +/-/reset zoom, ketuk dua kali zoom, roda Ctrl zoom. Geser tegak
  satu jari diteruskan ke gulir halaman. Filter Semua Tujuan,
  Coupang, dan Masih Antrean tetap bekerja; label ditempatkan
  anti-tumpuk dengan garis penunjuk.
- Ketuk simpul/pil membuka panel detail rit, palet aktual, status
  antre/selesai, estimasi jam truk berikutnya dari `schedTime`,
  tombol Filter di Dispatch, dan tombol KakaoMap. Penanda truk pada
  kurva rute adalah estimasi jadwal, bukan GPS truk sebenarnya.

### v4.7: widget bisa ditambahkan, adegan tidak kepotong

- Akar "Tidak dapat menambahkan widget" v4.6: bitmap adegan varian
  besar 800x600 (1,92 MB ARGB) dan 800x440 (1,41 MB) melewati batas
  transaksi Binder RemoteViews launcher; varian strip/mini yang
  bitmapnya lebih kecil berhasil terpasang. Semua bitmap kini
  dibatasi `MAX_SCENE_PIXELS = 140000` (maks ~560 KB ARGB), ukuran
  mengikuti options widget sebenarnya, dan digambar ulang saat
  widget diubah ukurannya (`onAppWidgetOptionsChanged`).
- Adegan memakai `fitXY`, bukan `centerCrop`, sehingga forklift dan
  truk selalu utuh pada rasio apa pun; geometri forklift dibatasi
  lebar kanvas dan palet selalu di kiri bak truk (0/10 jauh, 5/10
  tengah, 10/10 상차 완료).
- Pratinjau picker memakai layout pratinjau khusus sederhana
  (vektor langit/forklift/truk + teks contoh), bukan layout widget
  penuh, agar tidak kosong di launcher vivo.
- Strip/mini hanya dua baris teks: cuaca sebaris jurusan/estimasi
  dan tidak kepotong pada 40dp; scrim teks diperkuat untuk kontras
  di langit cerah. Ikon tetap SVG/vektor tanpa emoticon.
- Versi sinkron v4.7/versionCode 38, cache `cold-wms-v4.7-0`.

### v4.8: widget Sailfish sederhana, tanpa forklift/truk

- Keputusan Wahyu: gambar forklift dan truk pada widget dibuang karena
  background ilustrasi membuat tulisan tidak terbaca. Background semua
  varian kini ambience Sailfish sederhana: gradasi gelap, matahari/
  bulan kecil samar, awan/hujan/salju/kabut/bintang translusen, scrim
  tipis, dan teks putih/hijau muda kontras tinggi.
- Progres rit menjadi satu garis tipis di tepi bawah background:
  0/10 kosong, 5/10 separuh, 10/10 penuh; layout tetap menampilkan
  teks `상차 완료 · Selesai` saat selesai. Pratinjau picker memakai
  vektor ambience + garis yang sama, tanpa kendaraan.
- Isi utama semua varian (termasuk strip 4x1 dan mini 2x1): sisa
  truk, estimasi jam datang, jurusan berikutnya, dan progres rit;
  mini kini juga memuat jurusan, varian stok juga memuat sisa truk +
  jurusan. Teks satu baris ellipsize dan padding bawah menjaga garis
  progres tidak menimpa teks cuaca/update.
- Perbaikan v4.7 dipertahankan: bitmap dibatasi
  `MAX_SCENE_PIXELS = 140000`, ukuran mengikuti options widget,
  `fitXY` tanpa `centerCrop`, pratinjau khusus semua varian, refresh
  vector drawable, ketuk membuka Dispatch. Ikon tetap SVG/vektor
  tanpa emoticon; `tools/cek.py` menolak gambar forklift/truk kembali.
- Versi sinkron v4.8/versionCode 39, cache `cold-wms-v4.8-0`.

### v4.9: tipografi panel Jurusan tidak patah

- Bug screenshot Wahyu: badge status panjang menekan kolom judul
  panel detail peta sehingga "TRUK BERIKUTNYA · SIHEUNG" patah tiga
  baris dan nama tujuan Korea patah di tengah kata; legenda empat
  item flex sempit bertumpuk; pil tujuan masuk kolom tombol Atas.
- Kepala panel kini bertumpuk: eyebrow satu baris, nama tujuan satu
  baris `word-break: keep-all`, badge status baris sendiri. Estimasi
  dan baris plat/supir/palet dipisah; tiap potong metadata tidak
  patah di tengah kata. Statistik tiga kolom labelnya satu baris.
- Legenda menjadi grid dua kolom (empat kolom di layar lebar) dengan
  titik penanda tidak menyusut. Wadah pil tujuan diberi ruang kanan
  selebar tombol Atas dan ruang bawah agar pil terakhir bisa digulir
  melewati Atas/dock; target sentuh pil minimal 40px.
- Peta interaktif, widget Sailfish v4.8, header ikut gulir, tanpa
  Home, ikon SVG tanpa emoticon, data/rumus/Foto Laporan/CamScanner
  tidak berubah. `tools/cek.py` menolak regresi tulisan patah.
- Versi sinkron v4.9/versionCode 40, cache `cold-wms-v4.9-0`.

### v4.10: widget tanpa teks cuaca

- Keputusan Wahyu: keterangan cuaca seperti "sebagian cerah", suhu,
  lokasi cuaca, dan label live/cache dibuang dari semua enam varian
  widget dan pratinjau picker. Cuaca cukup diwakili ambience Sailfish
  interaktif secara visual (gradasi, matahari/bulan, awan/hujan/
  salju/kabut samar mengikuti cuaca dan jam).
- Isi widget tetap sisa truk, estimasi jam datang, jurusan, progres
  rit, garis progres tipis, dan `상차 완료 · Selesai` saat selesai.
  Data cuaca internal tetap diambil hemat untuk ambience; flag live
  dan label kondisi tidak lagi disimpan/ditampilkan.
- Panel peta rapi v4.9, semua varian bisa ditambahkan, pratinjau
  khusus, bitmap aman Binder, ikon SVG, header ikut gulir, tanpa
  Home dipertahankan. `tools/cek.py` menolak teks cuaca widget
  kembali.
- Versi sinkron v4.10/versionCode 41, cache `cold-wms-v4.10-0`.

### v4.11: widget tidak blank putih

- Bug screenshot Wahyu: beberapa widget terpasang sebagai kotak putih
  kosong berikon lingkaran samar. Itu placeholder launcher vivo:
  RemoteViews tidak pernah sampai. Akarnya keenam receiver widget
  `android:exported="false"`, sehingga broadcast
  `APPWIDGET_UPDATE` dari sistem/launcher tertahan; widget lama yang
  sempat diperbarui dari dalam aplikasi tampil, widget baru berhenti
  di placeholder putih. InitialLayout sendiri sudah gelap berteks.
- Perbaikan: keenam receiver `android:exported="true"`, `onEnabled`
  langsung menggambar isi saat widget pertama dipasang, update/resize
  per widget dibungkus fallback, dan `buildViews` yang gagal render
  mengembalikan layout fallback gelap Sailfish berteks "Ketuk untuk
  membuka aplikasi dan memuat sisa truk" — tidak pernah blank putih.
  Bila data belum ada, petunjuk gelap yang sudah ada tetap tampil.
- Background Sailfish gelap simpel tanpa teks cuaca/suhu/lokasi/live,
  isi sisa truk/estimasi/jurusan/progres/garis progres tipis, panel
  peta rapi, ikon SVG, header ikut gulir, tanpa Home dipertahankan.
  `tools/cek.py` menolak receiver exported=false dan fallback hilang.
- Versi sinkron v4.11/versionCode 42, cache `cold-wms-v4.11-0`.

### v4.12: input modal terang tidak hitam pekat

- Bug screenshot Wahyu: kolom tempel teks dan tanggal target Import
  Jadwal KakaoTalk hitam pekat di modal putih, teks/kursor sulit
  terlihat. Akarnya `html { color-scheme: dark }` untuk anti-putih
  overscroll membuat kontrol form bawaan WebView/Chrome digambar
  hitam, padahal modalnya terang.
- Semua modal iOS terang kini `color-scheme: light` dengan permukaan
  input `#f8fafc` (putih saat fokus), teks `#0f172a`, kursor biru,
  placeholder abu kontras, border slate terlihat, option select
  terang, ikon kalender tanpa filter gelap, dan tombol file terang.
  Audit pola sama: modal Foto Laporan, Tambah/Edit Rit, Koreksi
  Stok, dan SMS ikut terang; input kaca terang `.lg-input` dan
  tanggal header juga dikunci terang. Panel gelap Input Cepat tetap
  gelap (`.dark-glass-control`/`.dark-glass-select` tidak diubah).
- Kolom KakaoTalk diberi placeholder. Fungsi import, data, rumus,
  widget Sailfish tanpa teks cuaca dan tidak blank putih, panel peta
  rapi, ikon SVG dipertahankan. `tools/cek.py` menolak input modal
  gelap kembali.
- Versi sinkron v4.12/versionCode 43, cache `cold-wms-v4.12-0`.

### v4.13: widget blank putih akar sebenarnya elemen Space

- Sesudah v4.11/v4.12 strip tampil normal, tetapi varian
  ringkas/lebar/besar/stok tetap kotak putih placeholder launcher.
  Perbandingan layout: keempat varian blank memakai elemen
  `<Space>` sebagai spacer, strip/mini tidak. `<Space>` bukan view
  beranotasi `@RemoteView`, sehingga inflasi RemoteViews gagal di
  proses launcher dan placeholder putih tampil. Kegagalan inflasi
  di launcher tidak melempar exception ke aplikasi, jadi fallback
  gelap v4.11 tidak pernah terpicu; exported receiver bukan akar
  utamanya.
- Perbaikan: spacer keempat layout diganti `LinearLayout` kosong
  berbobot (view RemoteViews sah), pola layout mengikuti strip
  yang terbukti bekerja. Semua enam varian, pratinjau, dan fallback
  kini hanya memakai FrameLayout/LinearLayout/TextView/ImageView/
  ProgressBar. `tools/cek.py` menolak view di luar daftar
  RemoteViews, termasuk `<Space>` dan `<View>`.
- Background Sailfish tanpa teks cuaca, isi sisa truk/estimasi/
  jurusan/progres, garis progres tipis, import KakaoTalk terang
  v4.12, panel peta, ikon SVG dipertahankan.
- Versi sinkron v4.13/versionCode 44, cache `cold-wms-v4.13-0`.

### v4.14: widget 2×2 utama besar tanpa teks kepotong

- Wahyu kebanyakan memakai widget 2×2, termasuk Cold WMS. Varian
  ringkas 2×2 disempurnakan sebagai varian utama: sisa truk 38sp,
  jurusan 18sp, estimasi 17sp, rit 16sp, background Sailfish simpel
  tanpa teks cuaca/suhu/lokasi/live, garis progres tipis.
- Screenshot v4.13: "Estimasi ±15:00 · …" dan "Diperbarui
  15/12/2026 · …" kepotong ellipsis. Baris Diperbarui dibuang dari
  2×2; estimasi khusus 2×2 diringkas provider menjadi jam + sisa
  waktu, misalnya "±15:00 · 38m" atau "±15:00 · 1j38m".
  Teks inti 2×2 tanpa ellipsis; jurusan boleh dua baris, rit utuh,
  baris selesai menggantikan baris rit agar tidak bertambah tinggi.
- Tombol refresh kini sebaris judul di dalam layout, bukan melayang
  menimpa teks. Ukuran minimum/resize 2×2 180×180dp agar launcher
  tidak memaksa teks besar kepotong; target tetap 2×2.
- Semua varian tetap bisa ditambahkan, preview dan deskripsi tampil,
  perbaikan `<Space>` RemoteViews v4.13, import KakaoTalk terang,
  panel peta, ikon SVG, data/rumus dipertahankan. `tools/cek.py`
  memeriksa geometri teks terpanjang 2×2 dan menolak Diperbarui/
  ellipsis/teks kecil kembali.
- Versi sinkron v4.14/versionCode 45, cache `cold-wms-v4.14-0`.

### v4.15: widget glass ala OriginOS interaktif

- Wahyu menilai background interaktif widget kurang elegan dan
  meminta glass ala OriginOS khusus widget, tetap interaktif.
  Ambience Sailfish diganti kaca buram gelap elegan di semua enam
  varian: lapisan frost translusen dari atas, sheen diagonal
  bertepi lembut, highlight tepi perimeter + specular lengkung
  atas, sudut membulat besar, bayangan dalam dasar sangat tipis.
- Cuaca/jam tetap hidup samar di dalam kaca: gradasi langit tiga
  titik mengikuti fase, pendaran matahari/bulan mengikuti jam,
  awan buram berlapis, hujan/salju/kabut/petir/bintang lebih halus
  dan lebih samar dari sebelumnya. Tanpa teks cuaca/suhu/lokasi/
  live/cache, tanpa gambar kendaraan.
- Teks tetap kontras tinggi (scrim tipis sisi teks + palet kaca
  selalu gelap), 2×2 besar utuh tanpa ellipsis/Diperbarui, garis
  progres lebih tipis elegan. Pratinjau picker dan drawable dasar
  digambar ulang glass; deskripsi picker menyebut glass OriginOS.
- Semua varian tetap bisa ditambahkan, layout hanya view
  RemoteViews sah tanpa `<Space>`, bitmap dibatasi 140.000 piksel,
  import KakaoTalk terang, panel peta, ikon SVG, data/rumus
  dipertahankan. `tools/cek.py` menolak Sailfish kembali dan
  mewajibkan frost/sheen/highlight tepi glass.
- Versi sinkron v4.15/versionCode 46, cache `cold-wms-v4.15-0`.

### v4.16: widget glass OriginOS kaca buram murni statis

- Wahyu melihat v4.15 dan menilai background interaktif tidak
  elegan serta gambarnya mengganggu. Khusus widget, adegan latar
  dinamis dibuang total: tidak ada matahari/bulan, awan, hujan,
  salju, kabut, bintang, petir, atau gradasi langit mengikuti
  cuaca/jam.
- Semua enam varian memakai glass OriginOS kaca buram murni statis:
  gradasi biru-abu translusen lembut, lapisan frost, sheen diagonal
  sangat halus, highlight tepi + specular, sudut membulat besar,
  bayangan dalam tipis, dan tombol refresh kaca. Bitmap background
  tetap dibatasi 140.000 piksel dan hanya garis progres rit tipis
  yang berubah mengikuti data.
- Data latar dinamis juga dibuang dari payload aplikasi,
  SharedPreferences widget, dan pengambilan native; aplikasi utama
  tetap mempunyai cuaca/langitnya sendiri. Tik hemat 15 menit hanya
  menyegarkan estimasi dan progres.
- Isi 2×2 tetap besar utuh tanpa ellipsis/Diperbarui: sisa truk,
  jurusan, estimasi ringkas, rit, garis progres tipis. Semua varian
  tetap bisa ditambahkan dengan preview/deskripsi glass kaca buram,
  layout hanya view RemoteViews sah tanpa `<Space>`, import
  KakaoTalk terang, panel peta, ikon SVG, data/rumus dipertahankan.
- `tools/cek.py` menolak adegan latar dinamis kembali di renderer,
  provider/store, payload, drawable, strings, dan layout.
- Versi sinkron v4.16/versionCode 47, cache `cold-wms-v4.16-0`.

### v4.17: widget tekstur aplikasi dalam

- Wahyu tidak suka tampilan efek cahaya glass pada widget, terlihat
  aneh, dan meminta tekstur widget disamakan seperti aplikasi
  dalamnya. Efek cahaya dibuang: sheen diagonal, specular,
  highlight tepi mencolok, dan frost glass OriginOS tidak ada lagi
  di renderer, drawable, layout, preview, fallback, dan deskripsi.
- Semua enam varian memakai palet kartu aplikasi Cold WMS sendiri
  (`.lg-card-tint`): permukaan putih ke biru sangat muda yang datar
  bersih, border slate lembut `#D9E5EF`, sudut membulat 24dp, teks
  slate gelap `#0F172A`, teks sekunder `#475569`/`#5A6B80`, aksen
  biru aplikasi `#0284C7`/`#0369A1`, estimasi/selesai emerald
  `#047857`, tombol refresh pil putih `.lg-pill-btn` berikon biru.
  Bayangan teks juga dibuang; garis progres tipis aksen biru
  (emerald saat selesai) di atas rel slate muda, tanpa glow.
- Isi 2×2 tetap besar utuh tanpa ellipsis/Diperbarui: sisa truk,
  jurusan, estimasi ringkas, rit, garis progres tipis. Semua
  varian tetap bisa ditambahkan dengan preview/deskripsi tekstur
  kartu aplikasi, layout hanya view RemoteViews sah tanpa
  `<Space>`, bitmap dibatasi 140.000 piksel, import KakaoTalk
  terang, panel peta, ikon SVG, data/rumus dipertahankan.
- `tools/cek.py` menolak efek cahaya dan adegan latar dinamis
  kembali di renderer, provider/store, payload, drawable, layout,
  preview, fallback, dan deskripsi, serta mewajibkan palet kartu
  terang dan teks slate/aksen aplikasi.
- Versi sinkron v4.17/versionCode 48, cache `cold-wms-v4.17-0`.

### v4.18: keadaan selesai widget tanpa duplikat

- Screenshot Wahyu saat semua truk selesai: strip dobel
  "상차 완료 · antrean selesai" dan "상차 완료 · Selesai 10/10";
  2×2 "0 truk", "Tidak ada truk menunggu", dan "Antrean selesai"
  kepotong bawah. Akarnya pesan selesai ditulis ke field jurusan,
  estimasi, antrean, dan baris selesai sekaligus.
- Semua enam varian kini satu pesan selesai saja
  "상차 완료 · Selesai": strip menyatu satu baris dengan rit,
  mini satu baris ringkas, 2×2 judul + 0 truk besar +
  Rit 10/10 · 100% + pesan selesai utuh, lebar/daftar pesan di
  field utama, stok pesan di bawah progres. Field pengulang
  disembunyikan, garis progres penuh tetap tampil.
- Antrean kosong tetapi belum semua rit selesai juga satu pesan
  "Tidak ada truk menunggu" saja. Keadaan belum selesai tetap
  sisa truk/jurusan/estimasi/rit; baris antrean yang mengulang
  angka sisa truk tetap disembunyikan.
- Tekstur kartu aplikasi dalam v4.17 dipertahankan tanpa efek
  cahaya/glass, layout RemoteViews sah, import KakaoTalk terang,
  panel peta, ikon SVG, data/rumus dipertahankan.
- `tools/cek.py` menolak frasa selesai duplikat kembali dan
  memeriksa geometri strip/mini/2×2 keadaan selesai.
- Versi sinkron v4.18/versionCode 49, cache `cold-wms-v4.18-0`.

### v4.19: pesan selesai widget 2×2 utuh dua baris

- Screenshot Wahyu: widget 2×2 keadaan selesai hanya tampil
  "상차 완료 ·", kata "Selesai" hilang/kepotong walau ruang kosong
  masih banyak. Akarnya `widget_done` 2×2 `maxLines=1` tanpa
  ellipsis, sehingga teks yang tidak muat satu baris di launcher
  terpotong keras, bukan membungkus ke baris berikutnya.
- Pesan selesai 2×2 kini dua baris eksplisit
  "상차 완료 ·" / "Selesai" (`maxLines=2`, tanpa ellipsis), di bawah
  0 truk besar dan Rit 10/10 · 100%, garis progres penuh, tekstur
  kartu aplikasi dalam dipertahankan.
- Audit varian lain keadaan selesai tetap satu pesan utuh tanpa
  dobel: strip satu baris dengan rit, mini satu baris 12sp,
  lebar pesan di field utama dikecilkan ke 20sp agar utuh di
  samping 0 truk (ukuran normal 25sp direset tiap update),
  daftar pesan 16sp di field utama, stok pesan `maxLines=2`.
- `tools/cek.py` mewajibkan dua baris eksplisit 2×2, geometri
  keadaan selesai enam varian, dan menolak regresi satu baris.
- Versi sinkron v4.19/versionCode 50, cache `cold-wms-v4.19-0`.

### v4.20: ukuran widget sesuai nama, 2×2 benar-benar 2×2

- Screenshot Wahyu: widget bernama 2×2 menempati 3×3 dan tulisan
  "Selesai" kepotong bawah. Akarnya minimum/minResize 180×180dp:
  menurut rumus sel Android (min dp = 70×sel−30; 1=40, 2=110,
  3=180, 4=250) 180dp adalah ukuran 3 sel, sehingga launcher
  vivo memaksanya 3×3 walau targetCell 2×2. Isi lama (kepala 36,
  sisa truk 38sp, jurusan 18sp, estimasi/selesai 17sp, rit 16sp)
  juga lebih tinggi dari sel 2×2 nyata ~148×146dp.
- Audit semua enam varian, targetCell/min/minResize kini sesuai
  nama: Strip 4×1 250×40, Mini 2×1 110×40, Sisa Truk 2×2
  110×110, Truk Berikutnya 4×2 250×110, Antrean Truk 4×3
  250×180, Stok & Progres 4×2 250×110. Varian 4 sel lama
  minimumnya 180dp (3 sel) ikut dibetulkan; isi varian besar
  tidak diubah.
- Isi 2×2 dikecilkan agar muat sel nyata: padding 12/6/12,
  kepala 28dp judul "Cold WMS" saja (judul lama kepotong tombol
  refresh), sisa truk 32sp tetap terbesar, jurusan/estimasi/
  pesan selesai 15sp, rit 14sp. Geometri selesai ±140dp dan
  belum selesai ±142dp, di bawah tinggi sel nyata 146dp, tanpa
  ellipsis dan tanpa pesan dobel. Preview mengikuti.
- Tekstur kartu aplikasi dalam, aplikasi, import KakaoTalk
  terang, panel peta, ikon SVG, data/rumus dipertahankan.
- `tools/cek.py` mengaudit target/min/minResize keenam varian
  terhadap rumus sel dan geometri tinggi/lebar 2×2; minimum
  180dp pada 2×2 sengaja dimasukkan kembali terbukti TIDAK LOLOS.
- Versi sinkron v4.20/versionCode 51, cache `cold-wms-v4.20-0`.
