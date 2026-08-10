// Sinkronisasi drakor populer (KR) tiap malam 02:00 → MongoDB (L1).
// Throttled: 7s jeda antar judul agar MDL/Naver tidak kena rate-limit.
import cron from "node-cron";
import { getAggregatedMedia } from "../services/aggregator.js";

const TMDB_BASE = "https://api.themoviedb.org/3";
const TMDB_KEY = process.env.TMDB_API_KEY;
const SLEEP_MS = 7000; // jeda antar judul — jangan kurangi, MDL sensitif DDoS
const LIMIT = 20; // Top 20 trending TV

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Ambil daftar trending TV dari TMDB, filter HANYA KR
async function fetchTrendingKorean() {
  const url = `${TMDB_BASE}/trending/tv/week?api_key=${TMDB_KEY}&language=id-ID`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`TMDB trending ${res.status}`);
  const data = await res.json();
  return (data.results || [])
    .filter((t) => (t.origin_country || []).includes("KR"))
    .slice(0, LIMIT);
}

// Loop berurutan (for...of + await) — JANGAN Promise.all (rate-limit MDL)
export async function syncTrendingDrakor({ limit = LIMIT, silent = false } = {}) {
  const log = silent ? () => {} : console.log;
  log("[CRON] Memulai sinkronisasi drakor...");
  const shows = await fetchTrendingKorean();
  log(`[CRON] ${shows.length} drakor trending ditemukan (KR).`);
  let ok = 0;
  for (const show of shows.slice(0, limit)) {
    try {
      const res = await getAggregatedMedia(String(show.id), "tv");
      ok++;
      log(`[CRON] ✓ ${show.name} (${show.id}) → mdl:${res.mdl ? "yes" : "no"} naver:${Array.isArray(res.naver_news) ? res.naver_news.length : 0}`);
    } catch (err) {
      log(`[CRON] ✗ ${show.name} (${show.id}): ${err.message}`);
    }
    await sleep(SLEEP_MS); // throttle — jeda antar judul
  }
  log(`[CRON] Berhasil sinkronisasi ${ok} drakor.`);
  return ok;
}

// Jadwal: setiap hari 02:00 pagi
export function startCron() {
  cron.schedule("0 2 * * *", () => {
    console.log("[CRON] Jadwal 02:00 — mulai sinkronisasi...");
    syncTrendingDrakor().catch((err) => console.error("[CRON] Gagal:", err.message));
  });
  console.log("[CRON] Terjadwal: setiap hari 02:00 (0 2 * * *)");
}