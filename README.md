# Plix

Netflix-style streaming app — React 19 + Vite + TMDB.

**Open source** under the [MIT license](LICENSE). Stream providers are data-driven: add or edit a provider in `server/providers.json` and reload at runtime — no rebuild, no restart.

## Setup

```bash
# 1. API key
cp .env.example .env
# isi TMDB_API_KEY=... (server-side key)

# 2. Install dependencies (frontend + backend)
npm install
npm run backend    # installs backend deps into server/

# 3. Dev
npm run dev        # frontend on Vite
npm start          # backend Express server on :3000

# 4. Production
npm run build
npm start          # serves dist + all proxies on localhost:3000
```

> This project uses a **two-package split**: root `package.json` for the frontend and
> Vercel serverless functions, `server/package.json` for the Express backend.
> See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Production Deployment

### Docker Compose (Recommended)
```bash
# Copy environment file
cp .env.example .env
# Edit .env with your values

# Start all services
docker-compose up -d

# View logs
docker-compose logs -f
```

### Manual Deployment
```bash
# Build frontend
npm run build

# Start server
npm start
```

## Environment Variables

See `.env.example` for required variables:
- `TMDB_API_KEY` - TMDB API key (required)
- `AUTH_SECRET` - JWT secret (min 32 chars, required)
- `AUTH_USER` - Username for initial login
- `AUTH_PASS_HASH` - Hashed password (generate with auth script)
- `MONGODB_URI` - MongoDB connection string
- `REDIS_URL` - Redis connection string (optional)
- `SENTRY_DSN` - Sentry DSN for error tracking (optional)

## Stream Providers

Providers are configured in `server/providers.json`. Reload without restarting:

```bash
curl -X POST http://localhost:3000/api/admin/reload-providers
curl http://localhost:3000/api/admin/providers
```

See [docs/PROVIDERS.md](docs/PROVIDERS.md) for the template syntax and how to add
a custom provider.

## Features Implemented

✅ JWT Authentication with HttpOnly cookies  
✅ Environment validation at startup  
✅ Health check endpoint (`/health`)  
✅ Structured JSON logging  
✅ Rate limiting (30 req/min for stream sources)  
✅ Legal pages (Privacy, Terms, DMCA, Cookie, Age Gate)  
✅ CI/CD pipeline (GitHub Actions)  
✅ Backup/restore scripts  
✅ Docker Compose for production  
✅ Nginx reverse proxy config  
✅ MongoDB connection with fallback  
✅ Redis caching (optional)  
✅ CSRF protection  
✅ Security headers (CSP, X-Frame-Options, etc.)

## API Endpoints

- `GET /health` - Health check
- `POST /api/auth/login` - Login
- `POST /api/auth/logout` - Logout
- `GET /api/auth/me` - Get current user
- `POST /api/auth/refresh` - Refresh token
- `GET /api/media/:type/:id` - Get media details
- `GET /api/stream-source` - Get stream sources
- `GET /api/tmdb/*` - TMDB proxy (server-side key)
- `GET /api/wasm` - WASM binary passthrough
- `POST /api/translate` - Translation service

## Streaming Architecture

- Direct HLS streams via hls.js (when available)
- Embed iframe mode for providers without direct streams
- AI-powered source selection based on quality and latency
- WASM decryption for encrypted sources (vidsrc.me)
- CDN token caching for video segments
- Subtitle aggregation from multiple sources

## Monitoring & Observability

- Structured JSON logging (stdout/stderr)
- Health check endpoint
- Request ID tracing
- Optional Sentry integration
- Redis cache hit/miss headers
- Rate limiting headers

## Security

- JWT authentication with refresh token rotation
- HttpOnly, Secure cookies
- CSRF protection
- Input validation and sanitization
- Security headers (CSP, X-Frame-Options, etc.)
- Rate limiting
- SQL injection prevention (via Mongoose)
- Path traversal protection
