# Arsitektur Plix

| Komponen | Tanggung jawab |
| --- | --- |
| `plix-web` | Router, template Maud, penyimpanan lokal, subtitle dan pemutar dalam Rust/WASM |
| `plix-server` | Axum, autentikasi, proksi, agregasi, cache dan penjadwal |
| `src-tauri` | WebView desktop dan server loopback |
| `xtask` | Kompilasi WASM, wasm-bindgen, penyalinan aset dan versi cache offline |
| `server/providers.json` | Registry provider yang dapat dimuat ulang |

## Browser

`public/boot.js` memulai modul hasil wasm-bindgen. Semua data dinamis masuk melalui template dengan escaping atau textContent. Halaman legal berupa HTML statis yang dikompilasi ke WASM. Service worker menyimpan shell aplikasi untuk penggunaan offline dan melewatkan API serta konten video. hls.js dimuat lokal untuk browser tanpa dukungan HLS bawaan.

Router menerima tautan lama seperti `/#/movie/555` dan akses langsung `/movie/555`. Setiap perpindahan halaman mengganti nomor generasi sehingga respons lama tidak menimpa halaman aktif. Antarmuka mempertahankan kunci penyimpanan `myList`, `upel:history`, dan `sourceIdx_…`. Posisi pemutaran serial dipisahkan per musim dan episode. Untuk iframe tanpa pesan waktu pemutaran, sinkronisasi subtitle merupakan perkiraan.

## Server

`/api/tm/*` meneruskan permintaan katalog dengan kunci TMDB di server. `/api/media/{movie|tv}/{id}` membaca cache MongoDB jika ada, lalu meminta detail dari TMDB dan pengayaan untuk judul Korea. Sinkronisasi harian melewati cache dan memproses maksimal 20 judul dengan jeda tujuh detik.

`/api/stream-source` menyediakan daftar sumber dan pilihan utama. Bila hasil kosong atau pengguna memilih sumber embed, `/api/embed-sources` menyusun URL dari template provider aktif. Pemutaran bergantung pada dukungan browser, izin akses dan ketersediaan penyedia.

`/api/auth/login` menggunakan kredensial tunggal yang dikonfigurasi operator. Cookie akses dan refresh berlaku 15 menit dan tujuh hari. Untuk menulis data tanpa login, klien mengambil token dari `GET /api/auth/csrf` dan mengirimkan cookie beserta header `X-CSRF-Token` pada `POST /api/request-movie` atau `POST /api/translate`. Administrasi provider memerlukan sesi login.

## Deployment

Server menyajikan berkas dari `dist/`. Gunakan origin yang sama untuk UI dan API. Fungsi serverless Node lama telah dipindahkan ke router Axum. Jika menghosting frontend secara terpisah, gunakan reverse proxy menuju proses Axum untuk `/api/*` dan `/health` serta arahkan navigasi halaman ke index.html. Hosting statis saja tidak menjalankan backend.

Untuk Vercel, siapkan server Axum dengan domain HTTPS sendiri. Jalankan `cargo run --locked -p xtask -- vercel https://api.example.org` dengan domain server sebenarnya. Perintah ini menyiapkan `.vercel/output` lokal untuk deployment prebuilt. Aset dilayani secara statis, sementara permintaan API diteruskan ke domain Axum.
