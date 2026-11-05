# Stream Providers

Plix resolves stream sources through a pluggable provider registry. Each provider
knows how to build an embed URL and (for iframe-based providers) how to extract the
real `<iframe src>` from the embed page.

## File

`server/providers.json` — the single source of truth. Edit it, then call
`POST /api/admin/reload-providers` (no restart, no rebuild).

## Template Syntax

The `url` field is a template string. Placeholders are replaced at request time:

| Placeholder          | Replaced with                          |
| -------------------- | -------------------------------------- |
| `{type}`             | `"movie"` or `"tv"`                    |
| `{tmdb}`             | TMDB numeric ID                        |
| `{season}`           | season number, or `""` if not provided |
| `{episode}`          | episode number, or `""` if not provided |
| `{&season,episode}`  | `&s={season}&e={episode}` **only if both are present**, otherwise `""` |
| `{?season,episode}`  | `?s={season}&e={episode}` **only if both are present**, otherwise `""` |

Example — `https://embed.smashystream.com/playere.php?tmdb={tmdb}{&season,episode}`
becomes `https://embed.smashystream.com/playere.php?tmdb=777&s=3&e=4` for a TV
episode, and `https://embed.smashystream.com/playere.php?tmdb=555` for a movie.

## Provider Kinds

| `kind`           | Behavior                                                        |
| ---------------- | --------------------------------------------------------------- |
| `embed-iframe`   | Fetch the embed page, extract the first `<iframe src>`          |
| `embed-query`    | The URL itself is the embed URL (no fetch)                      |
| `vidsrcme-api`   | Query `data.vidsrcme.ru`, decrypt HLS via WASM (client-side)    |
| `vidsrc-sh`      | Pure Node.js fetcher for vidsrc.sh/buzz. Flow: vs_src.php → CFG → CONFIG → stream API → WASM decrypt → m3u8. Returns direct HLS URLs (no iframe needed). |

## Provider Fields

```json
{
  "id": "myprovider",
  "name": "My Provider",
  "priority": 99,
  "enabled": true,
  "kind": "embed-iframe",
  "url": "https://example.com/embed/{tmdb}{?season,episode}",
  "qualityHint": "HD"
}
```

- `priority` — lower is tried first when multiple providers succeed.
- `enabled: false` — kept in the file for reference but skipped at runtime.
- `qualityHint` — advisory label shown in the UI.

## Adding a Provider

1. Add a new entry to `server/providers.json`.
2. Restart or reload: `curl -X POST http://localhost:3000/api/admin/reload-providers`.
3. Verify: `curl http://localhost:3000/api/admin/providers`.

## Reloading at Runtime

```bash
curl -X POST http://localhost:3000/api/admin/reload-providers
```

Returns the number of providers reloaded. The server keeps serving without
dropping in-flight requests.