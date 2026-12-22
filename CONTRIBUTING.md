# Kontribusi Plix

Ikuti [panduan setup](README.md) dan [arsitektur](docs/ARCHITECTURE.md). Perubahan tampilan berada di plix-web. Perubahan kontrak HTTP perlu diperiksa di plix-server dan klien web.

Sebelum mengajukan PR, jalankan `npm run build`, `npm run lint`, dan `cargo test --locked`. Jika tersedia, uji juga workspace desktop dan Playwright sesuai README. Sertakan langkah reproduksi, hasil yang diharapkan, hasil aktual, OS, browser, dan versi Rust untuk laporan bug. Jangan sertakan kunci API atau cookie.

Lihat [registry provider](docs/PROVIDERS.md) untuk konfigurasi sumber pemutaran.
