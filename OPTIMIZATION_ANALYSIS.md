# Analisis Keringanan Project Plix Streaming

## 🔴 Heavy Dependencies (Bisa Dihapus/Diganti)

| Package | Size | Masalah | Rekomendasi |
|---------|------|---------|-------------|
| `browser-use-sdk` | ~5MB+ | **Tidak dipakai** di client/server | **Hapus** |
| `cheerio` | ~2MB | Hanya server, tapi bisa diganti native `DOMParser` | Hapus jika memungkinkan |
| `mongoose` | ~3MB | Optional (fallback in-memory ada) | **Pindah ke `devDependencies`** atau hapus kalau DB tidak kritis |
| `redis` | ~1MB | Optional (fallback in-memory ada) | **Pindah ke `devDependencies`** |
| `framer-motion` | ~500KB | Heavy animation lib | Ganti ke **CSS-only** atau `motion-one` (~15KB) |
| `hls.js` | ~300KB | Hanya untuk HLS player (tidak dipakai sekarang) | **Lazy load** atau hapus kalau pakai iframe only |

## 🟡 Build/Chunk Issues

```
dist/assets/index-B47M5uDv.js        450.13 kB │ gzip: 136.68 kB
dist/assets/index-BCieR8b7.js        624.37 kB │ gzip: 195.49 kB
```

- **2 chunk > 500KB** — butuh code splitting
- `react-router-dom` + `react` + `framer-motion` + `axios` + `hls.js` semua di chunk utama

## 🟢 Quick Wins (5 menit)

### 1. Hapus dependencies tidak terpakai (package.json)
```json
"dependencies": {
  // HAPUS: "browser-use-sdk": "^3.11.1",
  // HAPUS: "cheerio": "^1.2.0",  (server-only, bisa native)
  // PINDAH ke devDependencies: "mongoose", "redis"
}
```

### 2. Manual chunks di vite.config.js
```js
build: {
  rollupOptions: {
    output: {
      manualChunks: {
        'vendor-react': ['react', 'react-dom', 'react-router-dom'],
        'vendor-motion': ['framer-motion'],
        'vendor-stream': ['hls.js'],
        'vendor-utils': ['axios'],
      }
    }
  }
}
```

### 3. Lazy Load Heavy Components
```jsx
// src/pages/MovieDetail.jsx
const EmbedPlayer = lazy(() => import('../components/EmbedPlayer'));

// src/components/PlayerModal.jsx  
const EmbedPlayer = lazy(() => import('../components/EmbedPlayer'));
```

### 4. Server-Side Optimizations
1. **MongoDB connection** — connect lazy (hanya saat butuh), bukan startup
2. **Redis** — connect lazy, jangan block startup
3. **Cron** — hanya jalan kalau DB ready, skip kalau tidak

---

## Prioritas Tindakan

| Prioritas | Aksi | Estimasi Waktu | Impact |
|-----------|------|----------------|--------|
| **1** | Hapus `browser-use-sdk` | 1 menit | -5MB bundle |
| **2** | Pindah `mongoose`, `redis` ke devDependencies | 1 menit | -4MB production |
| **3** | Manual chunks di vite.config.js | 2 menit | Chunk < 200KB |
| **4** | Lazy load `EmbedPlayer` | 3 menit | Initial JS -50KB |
| **5** | Ganti `framer-motion` → CSS/ motion-one | 10 menit | -500KB |
| **6** | Hapus `hls.js` kalau iframe-only | 1 menit | -300KB |

---

## Catatan Tambahan

### Current Flow (sudah optimal untuk streaming)
- Server aggregator → `embedUrl` (iframe) → client render
- Fallback chain: Server aggregator → 21 iframe sources → error message
- AI picker test all sources, no early termination

### Masalah Server (perlu investigasi terpisah)
- Server sering `SIGTERM` sendiri (bukan crash)
- MongoDB connect/disconnect loop di log
- Perlu cek apakah process manager (PM2/dll) yang kill, atau memory leak

---

## File yang Perlu Diubah

1. `package.json` — hapus/pindah dependencies
2. `vite.config.js` — add manualChunks
3. `src/pages/MovieDetail.jsx` — lazy load EmbedPlayer
4. `src/components/PlayerModal.jsx` — lazy load EmbedPlayer
5. `server.js` — lazy connect MongoDB/Redis (optional)