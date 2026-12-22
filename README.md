# Plix

Plix menjalankan katalog film dan serial dengan Rust. Axum melayani API dan berkas web dari origin yang sama. Antarmuka dikompilasi ke WebAssembly. Aplikasi desktop Tauri menjalankan server yang sama di loopback.

## Menjalankan dari kode sumber

Gunakan Rust stable, pnpm, dan prasyarat native Tauri untuk build desktop. Pasang alat berikut sekali di komputer pengembangan.

```sh
rustup target add wasm32-unknown-unknown
cargo install wasm-bindgen-cli --version 0.2.130 --locked
pnpm install --frozen-lockfile --ignore-scripts
```

Versi CLI harus sesuai dengan crate wasm-bindgen dalam Cargo.lock. Build juga menerima biner wasm-bindgen di `target/tools/`. Satu-satunya dependensi dari pnpm adalah hls.js untuk browser yang memerlukan MediaSource.

Bila belum ada `.env`, salin `.env.example` lalu isi `TMDB_API_KEY` dan `AUTH_SECRET`. Buat secret dengan `openssl rand -hex 32`. Jangan simpan secret dalam direktori publik atau di Git. Variabel proses mengalahkan nilai dari berkas.

```sh
cargo run --locked -p xtask
cargo run --locked -p plix-server -- --dev
```

`npm run dev` menjalankan kedua perintah di atas. Buka URL yang muncul di terminal. Jika port yang dikonfigurasi (default 3000) sedang dipakai, mode `--dev` memilih port kosong dan melewati tugas cron untuk menghindari eksekusi ganda. Jalankan ulang perintah xtask setelah mengubah antarmuka.

Untuk produksi, gunakan `cargo build --locked --release -p plix-server`, lalu jalankan `target/release/plix-server` dari direktori yang berisi `dist/`, `server/providers.json`, dan konfigurasi server. Aktifkan `NODE_ENV=production` ketika menggunakan HTTPS.

## Desktop

```sh
npm run tauri:dev
# Untuk membuat paket distribusi
cargo install tauri-cli --version "^2" --locked
npm run tauri:build
```

Mode pengembangan membaca `.env` dari root proyek. Paket distribusi hanya menyertakan aset web dan konfigurasi provider. Simpan `TMDB_API_KEY` di berkas `.env` dalam direktori konfigurasi aplikasi atau variabel proses. Di macOS lokasinya `~/Library/Application Support/com.plix.desktop/.env`. Jika tidak ada `AUTH_SECRET`, desktop membuat secret sementara pada tiap peluncuran.

Tauri memakai `127.0.0.1` dan port konfigurasi. Saat port sedang dipakai, desktop memilih port kosong. Daftar dan riwayat lokal terikat pada origin dan profil browser. Browser biasa dan WebView Tauri dapat memiliki penyimpanan yang berbeda.

## Fitur opsional

- Isi `AUTH_USER` dan `AUTH_PASS_HASH` untuk login dan [administrasi provider](docs/PROVIDERS.md). Subperintah `cargo run --locked -p plix-server -- hash-password` membaca satu baris dari stdin dan menghasilkan hash PBKDF2. Pakai input dari pengelola kata sandi atau terminal dengan echo dimatikan.
- Isi `MONGODB_URI` untuk cache detail, laporan, event, dan sinkronisasi drakor harian pukul 02.00 waktu lokal server. Event kedaluwarsa setelah 30 hari. Saat database tidak tersedia, API laporan dan event mengembalikan `persisted: false`.
- Isi `REDIS_URL` untuk cache terjemahan bersama, `OPENSUBTITLES_API_KEY` untuk pencarian subtitle, serta `NAVER_CLIENT_ID` dan `NAVER_CLIENT_SECRET` untuk berita Korea.
- Periksa status pada [health](http://localhost:3000/api/health). Untuk menampilkan log, atur variabel proses `RUST_LOG=info`.

## Pengujian

```sh
npm run build
npm run lint
cargo test --locked
# Sertakan desktop pada komputer dengan prasyarat Tauri
cargo test --locked --workspace
```

Tes browser menggunakan Python, Playwright, Chromium, dan FFmpeg dengan libvpx. Tes menjalankan proses server terpisah pada port lokal, dengan respons media simulasi dan video uji buatan FFmpeg.

```sh
cargo build --locked -p plix-server
python3 -m venv ai-tester/venv
ai-tester/venv/bin/pip install playwright
ai-tester/venv/bin/playwright install chromium
ai-tester/venv/bin/python ai-tester/test_web.py
```

## Deployment

`docker compose up --build -d` menjalankan Axum, MongoDB, dan Redis. Atur `MONGO_ROOT_PASSWORD` dan `REDIS_PASSWORD` ke nilai berbeda yang aman untuk URL. Untuk volume lama gunakan kredensial yang sesuai. Gunakan profil `--profile tls` setelah menyiapkan sertifikat dan nama domain di nginx.conf. Untuk deployment tanpa container, gunakan satu proses Axum dengan struktur direktori di atas.

### Cloudflare Workers Free

Worker `rest-client` melayani frontend dari `dist/` dan API pada domain yang sama. Modul Rust `plix-worker` menangani rute, validasi parameter, dan daftar embed. JavaScript menjalankan permintaan HTTP, Cache API, dan akses D1. Tidak perlu `API_ORIGIN`, Docker, atau server SSH untuk versi ini.

1. Di pengaturan Worker, tambahkan **Secret** bernama `TMDB_API_KEY` berisi API key TMDB v3. Tambahkan `OPENSUBTITLES_API_KEY` jika memakai pencarian subtitle. Jangan letakkan secret dalam Git, `dist/`, atau variabel build frontend.
2. Hubungkan Workers Builds ke cabang `main` dengan root repositori, **Build command** `bash scripts/build-cloudflare.sh` dan **Deploy command** `npx wrangler@4 deploy`. Hapus argumen lama seperti `--assets .`. Build menghasilkan frontend di `dist/` dan modul API di `cloudflare/generated/`. Keduanya diabaikan Git.
3. Setelah deploy, buka `/api/health`. Pastikan `runtime` bernilai `workers-wasm` dan `tmdb` bernilai `configured`. Itu hanya memeriksa keberadaan kunci. Verifikasi akses dengan `/api/tm/trending/movie/week?page=1` dan pastikan JSON berisi `results`.
4. Jika pengaturan deploy SSH lama tidak digunakan, biarkan `DEPLOY_HOST` kosong. GitHub Actions tetap membangun Docker image dan melewati langkah SSH otomatis saat host kosong. Deploy Worker dilakukan oleh Workers Builds.

Untuk uji lokal, taruh secret di `.dev.vars` yang diabaikan Git. Jalankan dari root proyek.

```sh
bash scripts/build-cloudflare.sh
node --test cloudflare/api.test.js
npx wrangler@4 deploy --dry-run
npx wrangler@4 dev --local
```

**Cakupan Free** mencakup katalog, pencarian, detail TMDB, embed HTTPS yang aktif di `server/providers.json`, subtitle opsional, dan terjemahan. Katalog publik disimpan di Cache API selama lima menit kecuali pencarian. Pemutar bergantung pada ketersediaan penyedia embed. Versi ini tidak menjalankan adapter HLS native, prewarm server, login/admin, pengayaan MDL/Naver, sinkronisasi cron, MongoDB, atau Redis. Untuk fitur native gunakan Axum. Pantau [kuota Workers](https://developers.cloudflare.com/workers/platform/limits/) setelah deploy.

**D1 opsional** menyimpan laporan film dan event. Tanpa binding, API mengembalikan `persisted: false`. Untuk mengaktifkan, buat database `plix`, lalu tambahkan blok berikut ke `wrangler.toml` dengan UUID database yang sebenarnya.

```toml
[[d1_databases]]
binding = "DB"
database_name = "plix"
database_id = "<UUID>"
```

Jalankan `npx wrangler@4 d1 execute plix --remote --file=cloudflare/schema.sql` sebelum deploy dengan binding tersebut. Event lebih dari 30 hari dihapus saat event baru masuk.

Lihat [arsitektur](docs/ARCHITECTURE.md) dan [lisensi MIT](LICENSE).
