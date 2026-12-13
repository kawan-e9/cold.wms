# Cold WMS

Rekap gudang pendingin pabrik 3 Icefood & Vine, Eumseong: stok kamar K1–K6, produksi, pengiriman, dan laporan harian.

## Fitur
- Rekap stok per kamar K1–K6, inbound, outbound, dan produksi siang/malam
- **Foto Laporan**: foto laporan harian dibaca Gemini vision, divalidasi total dan distribusi kamar, deteksi versi ganda
- Backup JSON tervalidasi, peringatan penyimpanan penuh, rollover tanggal tengah malam
- Mode offline PWA dan APK full screen

## Struktur
| Bagian | Isi |
|---|---|
| `index.html` | Aplikasi web utama |
| `manifest.json`, `sw.js` | PWA dan cache offline |
| `app/` | Proyek Android (WebView), paket `id.cold.wms` |
| `docs/workflows/` | GitHub Actions build APK dan pemeriksa web |

## Android
Salin file web ke `app/src/main/assets/`, lalu `gradle assembleDebug`
(JDK 17, Android SDK 34). Workflow di `docs/workflows/android.yml`
membangun APK otomatis setelah dipindahkan ke `.github/workflows/`.

Lihat [LICENSE](LICENSE) dan [CHANGELOG.md](CHANGELOG.md).
