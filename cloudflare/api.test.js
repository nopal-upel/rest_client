import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dispatch, initSync } from "./generated/api.js";
import { handle } from "./api.js";

initSync({ module: new WebAssembly.Module(readFileSync(new URL("./generated/api_bg.wasm", import.meta.url))) });
const origin = "https://plix.example";
const run = (path, env = {}, options) => handle(new Request(origin + path, options), env, {}, dispatch);

test("health, missing credentials and unsupported paths", async () => {
  assert.equal((await (await run("/api/health")).json()).tmdb, "missing");
  assert.equal((await run("/api/tm/trending/movie/week")).status, 503);
  assert.equal((await run("/api/media/tv/0")).status, 400);
  assert.equal((await run("/api/tm/account/2")).status, 404);
  assert.equal((await run("/api/admin/providers")).status, 404);
  assert.equal((await run("/api/subtitles?type=tv&tmdb_id=4&languages=id")).status, 503);
});

test("catalog uses the server key and detail falls back to English", async t => {
  const env = { TMDB_API_KEY: "server-test" };
  const calls = [];
  t.mock.method(globalThis, "fetch", async url => {
    calls.push(new URL(url));
    if (url.pathname.includes("search")) return Response.json({ results: [] });
    return Response.json(url.searchParams.get("language") === "en-US"
      ? { overview: "Fallback", videos: { results: [1] } } : { title: "Judul" });
  });
  const res = await run("/api/tm/search/multi?query=a%26b&api_key=client", env);
  assert.deepEqual(await res.json(), { results: [] });
  assert.equal(calls[0].searchParams.get("query"), "a&b");
  assert.deepEqual(calls[0].searchParams.getAll("api_key"), ["server-test"]);
  const detail = await (await run("/api/media/movie/24", env)).json();
  assert.equal(detail.tmdb.title, "Judul");
  assert.equal(detail.tmdb.overview, "Fallback");
  assert.equal(calls.length, 3);
  assert.ok(calls.every(url => url.origin === "https://api.themoviedb.org"));
});

test("reports require same origin and CSRF, never claim persistence without D1", async () => {
  const csrf = await run("/api/auth/csrf");
  const body = JSON.stringify({ type: "movie", tmdb_id: 42 });
  const headers = { origin, "content-type": "application/json", "content-length": String(body.length) };
  const send = () => run("/api/request-movie", {}, { method: "POST", headers, body });
  assert.equal((await send()).status, 403);
  headers.cookie = csrf.headers.get("set-cookie").split(";")[0];
  headers["x-csrf-token"] = (await csrf.json()).token;
  assert.deepEqual(await (await send()).json(), { ok: true, persisted: false });
  headers.origin = "https://different.example";
  assert.equal((await send()).status, 403);
});

test("embed sources use the current registry", async () => {
  const data = await (await run("/api/stream-source?type=movie&tmdb=42")).json();
  assert.ok(data._meta.allSources.length > 0);
  assert.ok(data._meta.allSources.every(item => item.embedUrl.startsWith("https://")));
});

test("upstream errors never expose credentials", async t => {
  t.mock.method(globalThis, "fetch", async url => { throw new Error(url.href); });
  const res = await run("/api/tm/genre/movie/list", { TMDB_API_KEY: "test-only" });
  assert.equal(res.status, 502);
  assert.doesNotMatch(await res.text(), /test-only/);
});
