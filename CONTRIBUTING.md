# Contributing to Plix

Thanks for your interest in improving Plix! This project is open source under the
MIT license and community contributions are welcome.

## Development Setup

```bash
git clone <repo-url>
cd rest_client

# Frontend
npm install
npm run dev

# Backend (local streaming server)
cd server && npm install && cd ..
npm start
```

The frontend runs on Vite (`http://localhost:5173`) and the backend Express server
runs on `http://localhost:3000` (configured via `PORT` env var).

## Code Style

- Run `npm run lint` before submitting a change.
- Keep functions focused and avoid speculative features (see `CLAUDE.md`).
- Match the existing import style — the codebase uses ES modules (`import`/`export`).

## Pull Requests

1. Fork the repository and create a feature branch.
2. Make your changes with clear, conventional commit messages.
3. Ensure `npm run build` and `npm run lint` pass.
4. Open a PR describing the **what** and the **why**.

## Adding a Stream Provider

See [`docs/PROVIDERS.md`](docs/PROVIDERS.md) for the full guide. In short: edit
`server/providers.json`, reload via `POST /api/admin/reload-providers`, and you're done —
no rebuild or restart required.

## Reporting Issues

Please include:
- Steps to reproduce
- Expected vs. actual behavior
- Environment (OS, Node version, browser)