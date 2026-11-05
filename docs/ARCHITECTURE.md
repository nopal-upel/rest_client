# Architecture

Plix is a two-package project: a **frontend** (React + Vite, deployed to Vercel) and
a **backend** (Express + MongoDB, runs locally or on any Node host).

## Layout

```
rest_client/
├── package.json          # frontend deps + build scripts
├── server.js             # Express backend entrypoint
├── server/
│   ├── package.json      # backend deps only
│   ├── providers.json    # stream provider registry (data-driven)
│   ├── db.js             # MongoDB connection
│   ├── loadEnv.js        # env loader
│   ├── cron/syncTrending.js
│   ├── models/           # Mongoose models
│   └── services/         # stream aggregator, AI picker, etc.
├── src/                  # React frontend (pages, components, hooks)
├── api/                  # Vercel serverless functions (proxy + TMDB)
└── dist/                 # Vite build output (gitignored)
```

## Two-Package Split

| Package      | `npm install` runs in | Purpose                        |
| ------------ | --------------------- | ------------------------------ |
| root          | project root          | Frontend build + Vercel serverless functions |
| `server/`     | `cd server`           | Backend Express dependencies   |

**Why:** Vercel only installs the root `package.json` for serverless functions in
`api/`. `api/_db.js` imports `mongoose`, so `mongoose` must remain a root dependency
even though it is a backend-only module. Backend-only deps (express, redis, node-cron,
jose, etc.) live in `server/package.json` and are installed via the `backend` script.

## Request Flow

```
Browser
  └─ /api/stream-source?...  →  Vite dev proxy  →  server.js:3000
  └─ /api/media/:type/:id    →  Vercel serverless (api/media/[type]/[id].js)
                              └─ MongoDB (if configured) or TMDB direct fallback
```

## Stream Resolution

1. Client calls `/api/stream-source` with `{type, imdb, tmdb, season, episode}`.
2. `server/services/streamAggregator.js` iterates providers from `providers.json`
   (ordered by `priority`) and returns the first working source.
3. Each provider `kind` decides how to resolve:
   - `embed-iframe` — fetch HTML, extract `<iframe src>`.
   - `embed-query` — the template URL is the embed URL.
   - `vidsrcme-api` — query `data.vidsrcme.ru`, decrypt HLS via WASM.

## Admin Endpoints

| Method | Path                            | Description                              |
| ------ | ------------------------------- | ---------------------------------------- |
| `POST` | `/api/admin/reload-providers`   | Reload `providers.json` without restart  |
| `GET`  | `/api/admin/providers`          | List loaded providers                    |

## Data Sources

- **TMDB** — movie/TV metadata, posters, trailers.
- **MongoDB** — user lists, watch history, request logs (optional; falls back to TMDB).
- **Redis** — caching (optional).
- **Naver** — AI subtitle translation (optional).

## Environment

See `.env.example`. All settings are optional; the app degrades gracefully when a
service is unavailable.