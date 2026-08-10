# UpelFilm (rest_client)

Netflix-style streaming app — React 19 + Vite + TMDB.

## Setup

```bash
# 1. API key
cp .env.example .env
# isi TMDB_API_KEY=... (server-side key)

# 2. Dev
npm install
npm run dev

# 3. Production
npm run build
npm start          # serve dist + semua proxy di localhost:3000
```

## Arsitektur

- **Client** (`src/`): semua fetch TMDB lewat `/api/tm` (proxy) — **API key tidak pernah masuk bundle**. Cek: `grep -c api_key dist/assets/*.js` → 0.
- **Server** (`server.js`): Express — serve `dist/` + proxy TMDB (key server-side), torrent (apibay), CDN video, subtitle (yify/subtitlecat).
- **Dev**: `vite.config.js` proxy identik (key dari `process.env.TMDB_API_KEY`).

## Streaming

`StreamPlayer` = hls.js (proxy CDN) + WebTorrent fallback. Semua proxy hanya jalan via server/dev-server — `vite preview` tidak punya proxy, pakai `npm start`.
