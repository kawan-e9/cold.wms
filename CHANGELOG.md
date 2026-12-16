# Changelog

## 4.28 — 16 Desember 2026
- Sudut kanan 총합 (dan semua sudut ketiga tabel) round: tabel
  border-collapse:separate + radius eksplisit sel sudut 15px,
  tidak lancip lagi
- Kotakan angka stepper (- 24 +) seragam dengan tombol
  +6P/+12P/+18P: satu kotak, tombol -/+ transparan tanpa blur,
  pembatas tipis
- Kartu/pil cuaca Eumseong renggang: pil footer flex wrap gap 8px,
  tidak nempel pil status di atasnya
- Versi sinkron 4.28/versionCode 59 di manifest, build.gradle,
  build-apk.sh, APP_VERSION, dan cache sw.js; kunci tanda tangan
  tetap yang sama agar langsung ditimpa tanpa uninstall

## 4.27 — 16 Desember 2026
- Kotak Edit benar-benar dihapus: blur tombol global yang membuat
  kotak buram siku di belakang tulisan Edit dimatikan, tinggal ikon
  + teks Edit polos elegan seukuran label kartu
- Urungkan direnggangkan jelas: jarak atas 40px dari pil cuaca/status
  dan 34px ke kartu Perubahan terakhir, space-y footer yang
  menimpa margin dibuang
- Font dan kartu disesuaikan seragam: radius kartu KPI 24px sama
  dengan header/kartu lain, label KPI dan pil footer satu ukuran
  10.5px, padding kartu KPI disamakan
- Versi sinkron 4.27/versionCode 58 di manifest, build.gradle,
  build-apk.sh, APP_VERSION, dan cache sw.js; kunci tanda tangan
  tetap yang sama agar langsung ditimpa tanpa uninstall

## 4.26 — 16 Desember 2026
- Tanggal header tampil utuh: baris tanggal dipadatkan (tombol nav
  dan pil hari lebih ramping, huruf tanggal 12.5px) sehingga
  DD/MM/YYYY tidak kepotong lagi
- Kotak/pil pada tulisan Edit di kartu STOCK AWAL dibuang, tinggal
  ikon + teks Edit polos
- Tombol Urungkan direnggangkan lagi dari pil cuaca/status di
  atasnya (jarak atas 30px) dan kartu Perubahan terakhir (22px)
- Versi sinkron 4.26/versionCode 57 di manifest, build.gradle,
  build-apk.sh, APP_VERSION, dan cache sw.js; kunci tanda tangan
  tetap yang sama agar langsung ditimpa tanpa uninstall

## 4.25 — 16 Desember 2026
- Header kotak seragam seperti kartu lain: mode fullscreen/standalone
  tidak lagi memaksa panel header jadi siku (border-radius 24px sama
  dengan kartu KPI/konten)
- Tulisan CamScanner muat penuh: label dua baris Cam/Scanner, lima
  kotak aksi tingginya dikunci sama dan labelnya seragam dua baris
- Kartu/tombol Urungkan direnggangkan dari pil status di atasnya dan
  kartu Perubahan terakhir di bawahnya (jarak 16px)
- Versi sinkron 4.25/versionCode 56 di manifest, build.gradle,
  build-apk.sh, APP_VERSION, dan cache sw.js; kunci tanda tangan
  tetap yang sama agar langsung ditimpa tanpa uninstall

## 4.24 — 16 Desember 2026
- Spacing dilonggarkan: padding/margin header dan kartu diperbesar,
  jarak antar tombol aksi dan kartu KPI dilebarkan, label tombol tidak
  lagi menyenggol tepi ubin, nama perusahaan tampil utuh (tombol
  Install jadi ikon saja di layar sempit)
- CamScanner membuka aplikasi langsung: bridge native
  openAppPackage() memakai launch intent paket, intent URL web diberi
  host agar diteruskan Chrome ke aplikasi; Play Store hanya bila
  CamScanner tidak terpasang
- Versi sinkron 4.24/versionCode 55 di manifest, build.gradle,
  build-apk.sh, APP_VERSION, dan cache sw.js

## 4.23 — 16 Desember 2026
- Header dirombak jadi satu panel kaca selaras kartu KPI: judul
  perusahaan, baris tanggal, strip status antrean/stok tipis, dan
  lima aksi seragam sebaris (Import Jadwal, Foto Laporan, CamScanner,
  Koreksi Stok, Salin Laporan) menggantikan tombol warna-warni
  bertumpuk. Fungsi dan handler tidak berubah
- Versi sinkron 4.23/versionCode 54 di manifest, build.gradle,
  build-apk.sh, APP_VERSION, dan cache sw.js

## 4.22 — 16 Desember 2026
- Izin optimal jujur: RECEIVE_BOOT_COMPLETED (tik widget hidup lagi
  sesudah restart/update), REQUEST_IGNORE_BATTERY_OPTIMIZATIONS +
  dialog panduan izin, ACCESS_NETWORK_STATE (cek online/peringatan
  offline untuk Gemini foto), POST_NOTIFICATIONS + notifikasi native
  status sisa truk/ETA berikutnya. Tanpa CAMERA/lokasi/exact alarm
  yang tidak dipakai
- Versi sinkron 4.22/versionCode 53 di manifest, build.gradle,
  build-apk.sh, APP_VERSION, dan cache sw.js

## 4.21 — 15 Desember 2026
- Widget tegak 2×3 baru: sisa truk besar, jurusan, estimasi jam datang,
  tiga antrean berikutnya, progres rit, tekstur kartu aplikasi Cold WMS
  + garis progres

## 1.2 — 14 Desember 2026
- Deteksi versi ganda Foto Laporan membandingkan inbound per kamar
- Impor koreksi menulis nol, pratinjau produksi 청/백, tanggal invalid diblokir
- Struktur proyek Android lengkap di repo, workflow build APK

## 1.1 — 13 Desember 2026
- Perbaikan label tombol aksi cepat kepotong di HP

## 1.0 — 13 Desember 2026
- Perbaikan bug inti: impor backup tervalidasi, penyimpanan penuh,
  rollover tengah malam, offline cache, Gemini key via header
- Fitur Foto Laporan dengan Gemini vision
