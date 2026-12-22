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

### Cloudflare Workers

Worker menyajikan aset dari `dist/` dan meneruskan `/api`, `/api/*` serta `/health` ke server Axum. Jalankan `plix-server` di host yang mendukung proses Rust atau Docker. Dockerfile proyek memakai port 3000. Sediakan `AUTH_SECRET` (minimal 32 karakter) dan `TMDB_API_KEY` di server. Pastikan `https://domain-backend/api/health` mengembalikan JSON sebelum menghubungkan Worker.

Di Workers Builds gunakan root repositori, build command `bash scripts/build-cloudflare.sh`, dan deploy command `npx wrangler@4 deploy`. Skrip menyiapkan target Rust dan wasm-bindgen jika belum ada. Jangan gunakan direktori root sebagai direktori aset.

Di pengaturan Worker `rest-client`, simpan `API_ORIGIN` sebagai **Secret** dengan nilai seperti `https://api.example.org` (ganti dengan origin HTTPS Axum, tanpa path dan berbeda dari domain Worker). Tanpa origin yang valid API akan merespons 503. Jika memakai workflow SSH GitHub Actions, isi juga `DEPLOY_HOST`, `DEPLOY_USER`, dan `DEPLOY_SSH_KEY` untuk server yang sudah disiapkan di `/opt/plix`.

Untuk pengujian lokal, jalankan build di atas lalu `npx wrangler@4 dev`. Gunakan `.dev.vars` untuk `API_ORIGIN` lokal. Periksa `/style.css`, `/plix_bg.wasm`, dan `/api/health` setelah deploy. Dua aset pertama harus berstatus 200 dan endpoint terakhir harus menyajikan JSON dari Axum.

Lihat [arsitektur](docs/ARCHITECTURE.md) dan [lisensi MIT](LICENSE).
