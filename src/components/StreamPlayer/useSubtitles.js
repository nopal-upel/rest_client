// Subtitle fetch/parse/translate/offset/auto-sync logic.
// WebAudio auto-sync (startAutoSync) preserved exactly.
import { useEffect, useRef, useState, useCallback } from "react";

const SUB_PROXY = "/api/sub";
const SC_PROXY = "/api/sc";

/* ---------- minimal zip (single-file, deflate/stored) via native DecompressionStream ---------- */
async function unzipFirst(buf) {
  const u8 = new Uint8Array(buf);
  const dv = new DataView(buf);
  const out = [];
  let off = 0;
  while (off + 4 <= u8.length && String.fromCharCode(...u8.slice(off, off + 4)) === "PK\x03\x04") {
    const method = dv.getUint16(off + 8, true);
    const compLen = dv.getUint32(off + 18, true);
    const fnLen = dv.getUint16(off + 26, true);
    const exLen = dv.getUint16(off + 28, true);
    const start = off + 30 + fnLen + exLen;
    const data = u8.slice(start, start + compLen);
    if (method === 8 && "DecompressionStream" in window) {
      const ds = new DecompressionStream("deflate-raw");
      out.push(await new Response(new Blob([data]).stream().pipeThrough(ds)).arrayBuffer());
    } else if (method === 0) {
      out.push(data);
    }
    off = start + compLen;
  }
  return out;
}

/* ---------- SRT parse/build + Google Translate fallback ---------- */
function stripHtml(s) {
  return s
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}
function parseSrt(srt) {
  const lines = srt.replace(/\r/g, "").split("\n");
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i].trim();
    if (/^\d+$/.test(line) && i + 1 < lines.length && lines[i + 1].includes("-->")) {
      const cue = lines[i + 1];
      const text = [];
      i += 2;
      while (i < lines.length && lines[i].trim() !== "") {
        text.push(stripHtml(lines[i]));
        i++;
      }
      blocks.push({ cue, text });
    } else {
      i++;
    }
  }
  return blocks;
}

// Parse cue timestamp string ("HH:MM:SS.mmm" or "MM:SS.mmm" or with comma) → seconds
function parseCueTime(ts) {
  const m = ts.trim().match(/(?:(\d{1,2}):)?(\d{1,2}):(\d{2})[,.](\d{3})/);
  if (!m) return 0;
  return (+m[1] || 0) * 3600 + +m[2] * 60 + +m[3] + +m[4] / 1000;
}
function blocksToCues(blocks) {
  return blocks.map((b) => {
    const parts = b.cue.split("-->");
    const start = parseCueTime(parts[0] || "");
    const end = parseCueTime(parts[1] || "");
    return { start, end, text: b.text };
  }).filter((c) => c.end > c.start);
}

// Shift semua timestamp SRT/VTT cue sebesar sec (detik, bisa negatif) — universal.
function shiftCue(cue, sec) {
  return cue.replace(/(?:(\d{2}):)?(\d{2}):(\d{2})[,.](\d{3})/g, (_m, h, mi, s, ms) => {
    const t = (+h || 0) * 3600 + +mi * 60 + +s + (+ms / 1000) + sec;
    const clamped = Math.max(0, t);
    const H = String(Math.floor(clamped / 3600)).padStart(2, "0");
    const M = String(Math.floor((clamped % 3600) / 60)).padStart(2, "0");
    const S = String(Math.floor(clamped % 60)).padStart(2, "0");
    const MS = String(Math.round((clamped % 1) * 1000)).padStart(3, "0");
    return `${H}:${M}:${S}.${MS}`;
  });
}

// ── Auto-sync: potong "era intro" (logo studio, credit pembuka) supaya sub
// pertama muncul pas konten mulai — tanpa UI, murni heuristik timing.
const INTRO_MAX = 60;
const INTRO_GAP = 90;
const LEAD_MIN = 8;
function cueTimes(cue) {
  const ms = [...cue.matchAll(/(?:(\d{2}):)?(\d{2}):(\d{2})[,.]*(\d{3})/g)];
  const t = (m) => (m ? (+m[1] || 0) * 3600 + +m[2] * 60 + +m[3] + +m[4] / 1000 : NaN);
  return { s: t(ms[0]), e: t(ms[1]) };
}
function autoAlignIntro(blocks, opts) {
  if (blocks.length < 2) return blocks;
  const { leadShift = true } = opts || {};
  const tt = blocks.map((b) => cueTimes(b.cue));
  let contentStart = null;
  for (let i = 0; i < tt.length - 1; i++) {
    if (tt[i].s <= INTRO_MAX && tt[i + 1].s - tt[i].e >= INTRO_GAP) { contentStart = tt[i + 1].s; break; }
  }
  if (contentStart === null && leadShift && tt[0].s >= LEAD_MIN) contentStart = 0;
  if (contentStart === null) return blocks;
  const kept = blocks.filter((_, i) => tt[i].e > contentStart);
  if (!kept.length) return blocks;
  const shift = contentStart - cueTimes(kept[0].cue).s;
  if (shift !== 0) return kept.map((b) => ({ ...b, cue: shiftCue(b.cue, shift) }));
  return kept;
}

/* ── Auto-sync subtitle via korelasi audio ↔ cue ──
 * Subtitle yify di-sync ke release tertentu (WEB-DL), video vidsrcme bisa
 * release lain (YTS WEBRip dll) → offset konstan per film, beda antar film.
 * Algoritma: sample energy frekuensi suara (300Hz–3kHz, band dialog) tiap 0.5s
 * sambil video jalan; cari offset yg membuat subtitle aktif bertepatan dgn
 * suara manusia (korelasi silang, z-score). Aman: jika CORS-tainted, data
 * kosong, atau pola tak jelas → batal diam, tanpa efek samping.
 */
function startAutoSync(video, cues, onOffset) {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC || !video || !cues || cues.length < 5) return null;
  let cleanup = null;
  const begin = () => {
    try {
      let ctx, analyser, src, raf, cancelled = false;
      ctx = new AC();
      src = ctx.createMediaElementSource(video);
      analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      src.connect(analyser);
      src.connect(ctx.destination); // wajib — audio tetap keluar
      // JANGAN ctx.close()/disconnect saat selesai: MediaElementSource
      // disconnect memutus rantai audio video secara permanen (bug lama).
      // Biarkan context hidup — video tetap bersuara, hanya analyser berhenti.
      if (ctx.state === "suspended") ctx.resume();
      const freq = new Uint8Array(analyser.frequencyBinCount);
      const sr = ctx.sampleRate || 48000;
      const lo = Math.max(0, Math.floor((300 / (sr / 2)) * analyser.frequencyBinCount));
      const hi = Math.min(analyser.frequencyBinCount - 1, Math.ceil((3000 / (sr / 2)) * analyser.frequencyBinCount));
      const BIN = 0.5; // detik per bin
      const MIN_N = 40; // ~20 dtk data minimum
      const MAX_N = 240; // berhenti ~120 dtk video
      const speech = []; // sparse: speech[binIdx] = energy
      // Watchdog: jika video pause lama sebelum data cukup, berhenti diam.
      const watchdog = setTimeout(() => { if (!cancelled) finish(); }, 150_000);
      const scan = () => {
        if (cancelled) return;
        analyser.getByteFrequencyData(freq);
        let e = 0;
        for (let i = lo; i <= hi; i++) e += freq[i];
        e /= (hi - lo + 1);
        const idx = Math.floor(video.currentTime / BIN);
        speech[idx] = e;
        const filled = speech.filter((v) => v !== undefined).length;
        if ((filled >= MIN_N && (video.paused || video.ended)) || idx >= MAX_N) { finish(); return; }
        raf = requestAnimationFrame(scan);
      };
      const scoreAt = (k, n, idxArr, spArr, cueActFull) => {
        let a = 0, ca = 0, b = 0, cb = 0;
        for (let i = 0; i < n; i++) {
          const ci = idxArr[i] - k;
          if (ci < 0 || ci >= cueActFull.length) continue;
          const v = spArr[i];
          if (cueActFull[ci]) { a += v; ca++; } else { b += v; cb++; }
        }
        return (ca && cb) ? a / ca - b / cb : -Infinity;
      };
      const finish = () => {
        cancelled = true;
        clearTimeout(watchdog);
        cancelAnimationFrame(raf);
        // jangan disconnect src — audio harus tetap jalan
        const idxArr = [], spArr = [];
        speech.forEach((v, i) => { if (v !== undefined) { idxArr.push(i); spArr.push(v); } });
        const n = idxArr.length;
        if (n < MIN_N) return;
        const tot = spArr.reduce((a, b) => a + b, 0);
        if (tot <= 0) return; // CORS-tainted → data nol
        const T = Math.max(...idxArr) + 1;
        const cueActFull = new Uint8Array(T);
        for (const c of cues) {
          const s = Math.round(c.start / BIN), en = Math.min(T - 1, Math.round(c.end / BIN));
          for (let i = Math.max(0, s); i <= en; i++) cueActFull[i] = 1;
        }
        const actN = cueActFull.reduce((a, b) => a + b, 0);
        if (actN < T * 0.12 || actN > T * 0.9) return; // pola cue tak berguna
        const K = Math.round(30 / BIN); // ±30 dtk
        let bestK = 0, bestS = -Infinity, sumS = 0, cntS = 0;
        const scores = [];
        for (let k = -K; k <= K; k++) {
          const s = scoreAt(k, n, idxArr, spArr, cueActFull);
          if (s === -Infinity) continue;
          scores.push(s);
          sumS += s; cntS++;
          if (s > bestS) { bestS = s; bestK = k; }
        }
        if (cntS < 5 || bestK === 0) return;
        const mean = sumS / cntS;
        const sd = Math.sqrt(scores.reduce((a, x) => a + (x - mean) ** 2, 0) / cntS);
        const prev = scoreAt(bestK - 1, n, idxArr, spArr, cueActFull);
        const next = scoreAt(bestK + 1, n, idxArr, spArr, cueActFull);
        if (bestS <= prev || bestS <= next) return; // bukan puncak lokal
        if (bestS - mean < 1.2 * sd) return; // puncak tak signifikan
        onOffset(Math.round(bestK * BIN * 2) / 2);
      };
      raf = requestAnimationFrame(scan);
      cleanup = () => {
        cancelled = true;
        clearTimeout(watchdog);
        cancelAnimationFrame(raf);
        // jangan disconnect src / close ctx — audio tetap jalan
      };
    } catch {
      cleanup = null; // AC gagal → diam
    }
  };
  if (video.paused) {
    const once = () => { video.removeEventListener("play", once); begin(); };
    video.addEventListener("play", once);
    cleanup = () => video.removeEventListener("play", once);
  } else {
    begin();
  }
  return cleanup;
}

// Free Google Translate endpoint (no key). Proxy via server BFF (/api/translate).
// Server handles batching internally (up to 500 lines) + caches 7 days.
async function translateTexts(texts, from = "en", to = "id") {
  const out = new Array(texts.length);
  const BATCH = 100;
  for (let i = 0; i < texts.length; i += BATCH) {
    const chunk = texts.slice(i, i + BATCH);
    const j = await (await fetch("/api/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ texts: chunk, from, to }),
    })).json();
    const parts = j.translated || [];
    for (let k = 0; k < chunk.length; k++) out[i + k] = parts[k] || "";
  }
  return out;
}

export default function useSubtitles({ videoRef, mImdb, mTmdb, title, year, season, episode, sourceTagRef, setMsg, subsRef }) {
  const subCuesRef = useRef([]); // [{start, end, text[]}] — original timing, no offset
  const subMetaRef = useRef(null); // { label, blocks } — untuk rebuild saat offset berubah
  const subNoteTimerRef = useRef(null);
  const subOffsetRef = useRef(0);
  const autoStopRef = useRef(null); // cleanup auto-sync
  const autoSyncDoneRef = useRef(false); // sekali per film
  const attachSubRef = useRef(null); // attachSub dari hook, dipanggil handler luar
  const loadSubsRef = useRef(null); // loadSubsWithRetry dari effect per-film
  const subFileRef = useRef(null);

  const [subLabel, setSubLabel] = useState(null);
  const [subNote, setSubNote] = useState(null);
  const [activeCues, setActiveCues] = useState([]);
  const [subOffset, setSubOffset] = useState(0);
  const [subsOn, setSubsOn] = useState(true);

  const OFFSET_KEY = `upel:suboffset:${mImdb || mTmdb || ""}`;

  // toast sementara, auto-hilang 4 detik
  const flashSubNote = useCallback((t) => {
    setSubNote(t);
    clearTimeout(subNoteTimerRef.current);
    subNoteTimerRef.current = setTimeout(() => setSubNote(null), 4000);
  }, []);

  // ── Active cue computation: called on every timeupdate ──
  // subCuesRef stores cues at ORIGINAL timing (no offset baked in).
  // Offset is applied ONLY here in the filter — never anywhere else.
  const computeActiveCues = useCallback((currentTime) => {
    const offset = subOffsetRef.current;
    const cues = subCuesRef.current;
    if (!cues.length) { setActiveCues([]); return; }
    // offset > 0 → subtitle should show LATER  → currentTime must reach (start + offset)
    // offset < 0 → subtitle should show EARLIER → (start + offset) is sooner
    const active = cues.filter(
      (c) => currentTime >= c.start + offset && currentTime <= c.end + offset
    );
    setActiveCues(active);
  }, []);

  // ── attachSub: stores ORIGINAL (unshifted) cues into subCuesRef ──
  // Offset is applied solely inside computeActiveCues via subOffsetRef.
  // Do NOT bake offset into cue timestamps here — that causes double-application.
  const attachSub = useCallback((blocks, label) => {
    subMetaRef.current = { label, blocks };
    subCuesRef.current = blocksToCues(blocks); // original timing, no offset
    setSubLabel(label);
    attachSubRef.current = attachSub; // expose untuk upload kustom
    // Immediately render cues for current playback position
    if (videoRef.current) computeActiveCues(videoRef.current.currentTime);
    if (!autoSyncDoneRef.current && videoRef.current) {
      autoSyncDoneRef.current = true;
      try {
        if (!localStorage.getItem(OFFSET_KEY)) {
          autoStopRef.current = startAutoSync(videoRef.current, subCuesRef.current, (off) => {
            autoStopRef.current = null;
            subOffsetRef.current = off;
            setSubOffset(off);
            try { localStorage.setItem(OFFSET_KEY, String(off)); } catch { /* ignore */ }
            flashSubNote(`Subtitle disinkronkan otomatis (${(off > 0 ? "+" : "") + off}s)`);
            computeActiveCues(videoRef.current?.currentTime || 0);
          }) || null;
        }
      } catch { /* ignore */ }
    }
    return true;
  }, [computeActiveCues, flashSubNote, OFFSET_KEY, videoRef]);

  // ── per-film effect: subtitle auto-fetch & smart ranking ──
  useEffect(() => {
    let cancelled = false;
    let subTries = 0;
    const MAX_SUB_TRIES = 6;

    // Retry loop: film baru sering belum punya sub
    async function loadSubsWithRetry(imdb) {
      if (cancelled) return;
      const found = await loadSubs(imdb);
      if (cancelled) return;
      if (found) { setSubNote(null); return; }
      if (subTries < MAX_SUB_TRIES) {
        subTries++;
        setSubNote(`Subtitle belum tersedia — coba lagi otomatis (${subTries}/${MAX_SUB_TRIES})…`);
        setTimeout(() => loadSubsWithRetry(imdb), 30_000 * Math.pow(1.5, subTries - 1));
      } else {
        setSubNote(null);
      }
    }

    async function loadSubs(imdb) {
      // Tier 1: YIFY native Indonesian
      try {
        const html = await (await fetch(`${SUB_PROXY}/movie-imdb/${imdb}`)).text();
        const links = (re) => [...html.matchAll(re)].map((x) => x[1]);

        const indo = links(/\/subtitles\/([^"]*indonesian-yify-\d+)/g);
        for (const link of indo) {
          const srt = await fetchSubSrt(link);
          if (!srt) continue;
          const blocks = parseSrt(srt);
          if (!blocks.length) continue;
          const aligned = autoAlignIntro(blocks, { leadShift: sourceTagRef.current?.code !== "HD" });
          return attachSub(aligned, "Bahasa Indonesia (OpenSubtitles)");
        }

        // Tier 2: YIFY English/Malay → auto-translate
        const fb = links(/\/subtitles\/([^"]*(?:english|malay)-yify-\d+)/g);
        for (const link of fb) {
          const srt = await fetchSubSrt(link);
          if (!srt) continue;
          const blocks = parseSrt(srt);
          if (!blocks.length) continue;
          setMsg("Menerjemahkan subtitle ke Bahasa Indonesia…");
          const trimmed = autoAlignIntro(blocks);
          const translated = await translateBlocksToBlocks(trimmed);
          if (!translated) continue;
          return attachSub(translated, "Bahasa Indonesia (terjemahan)");
        }
      } catch {
        /* subs optional — don't block playback */
      }

      // Tier 3: subtitlecat.com fallback (OpenSubtitles REST v1 is dead — removed)
      try {
        if (!title) return false;
        // Bersihkan judul: buang suffix episode ("— S1 E1"), tahun dalam kurung
        const base = title
          .replace(/\((\d{4})\)/g, "")
          .replace(/[—\-–].*$/, "")
          .trim();
        const words = base
          .toLowerCase()
          .replace(/[^a-z0-9 ]/g, " ")
          .trim()
          .split(/\s+/)
          .filter(Boolean);
        // Query tambah season/episode agar subtitlecat return episode yang benar
        const epTag = season && episode ? ` S${String(season).padStart(2, "0")}E${String(episode).padStart(2, "0")}` : "";
        const q = encodeURIComponent(`${base} ${year || ""}${epTag}`.trim());
        const sh = await (await fetch(`${SC_PROXY}/index.php?search=${q}`)).text();
        const cands = [...sh.matchAll(/href="(subs\/\d+\/[^"]+\.html)"/g)]
          .map((x) => x[1])
          .filter((h, i, a) => a.indexOf(h) === i);
        if (!cands.length) return false;

        const wantEp = season && episode ? `s${String(season).padStart(2, "0")}e${String(episode).padStart(2, "0")}` : null;
        const score = (slug) => {
          const s = decodeURIComponent(slug).toLowerCase();
          let n = 0;
          if (year && s.includes(String(year))) n += 40;
          for (const w of words) if (w.length > 2 && s.includes(w)) n += 10;
          // Konten dewasa → diskualifikasi (parody "XXX", Onlyfans, dll)
          if (/xxx|porn|onlyfans|\bx\s*t\d|hentai|erotic|\(x\)/.test(s)) n -= 300;
          // Episode: match eksplisit = kuat; episode lain = kalah
          const epM = s.match(/s(\d{1,2})e(\d{1,2})/);
          if (epM) {
            if (wantEp && epM[1].padStart(2, "0") === String(season).padStart(2, "0") && epM[2].padStart(2, "0") === String(episode).padStart(2, "0")) n += 120;
            else n -= 100;
          }
          if (/making\.?of|documentary|the\.story\.of/.test(s)) n -= 60;
          if (/\.x\d{2}\.|complete\.series|season\s*\d|boxset/.test(s)) n -= 50;
          if (/-en\.|\.en\.|english|\.en2\./.test(s)) n += 5;
          return n;
        };
        cands.sort((a, b) => score(b) - score(a));

        const vdur = videoRef.current?.duration || 0;
        for (const page of cands) {
          try {
            const ph = await (await fetch(`${SC_PROXY}/${page}`)).text();
            const enSrt = ph.match(/href="(\/subs\/[^"]+-en\.srt)"/)?.[1];
            if (!enSrt) continue;
            const srt = await (await fetch(`${SC_PROXY}${enSrt}`)).text();
            const blocks = parseSrt(srt);
            if (!blocks.length) continue;
            if (vdur > 3600) {
              const subEnd = Math.max(...blocks.map((b) => cueTimes(b.cue).e));
              if (subEnd < vdur * 0.55) continue;
            }
            setMsg("Menerjemahkan ke Bahasa Indonesia…");
            const trimmed = autoAlignIntro(blocks, { leadShift: sourceTagRef.current?.code !== "HD" });
            const translated = await translateBlocksToBlocks(trimmed);
            if (translated) return attachSub(translated, "Bahasa Indonesia (terjemahan)");
          } catch { /* coba kandidat berikutnya */ }
        }
        return false;
      } catch {
        return false;
      }
    }

    // fetch zip → first .srt file, or null
    async function fetchSubSrt(link) {
      try {
        const res = await fetch(`${SUB_PROXY}/subtitle/${link}.zip`);
        if (!res.ok) return null;
        const parts = await unzipFirst(await res.arrayBuffer());
        if (!parts.length) return null;
        const srt = new TextDecoder().decode(parts[0]);
        if (!srt.includes("-->") || !parseSrt(srt).length) return null;
        return srt;
      } catch { return null; }
    }

    // Translate blocks, return translated blocks (not VTT — we use overlay now)
    async function translateBlocksToBlocks(blocks) {
      try {
        if (!blocks.length) return null;
        const all = blocks.flatMap((b) => b.text);
        const tr = await translateTexts(all);
        let k = 0;
        return blocks.map((b) => ({ ...b, text: b.text.map(() => tr[k++]) }));
      } catch { return null; }
    }

    loadSubsRef.current = loadSubsWithRetry;
    return () => {
      cancelled = true;
      loadSubsRef.current = null;
      subCuesRef.current = [];
      autoStopRef.current?.();
      autoStopRef.current = null;
      autoSyncDoneRef.current = false;
      attachSubRef.current = null;
    };
  }, [mImdb, mTmdb, title, year, season, episode, sourceTagRef, setMsg, videoRef, attachSub, OFFSET_KEY]);

  // expose API ke useVideoStream (via ref — avoid circular hook deps)
  useEffect(() => {
    subsRef.current = {
      computeActiveCues,
      flashSubNote,
      loadSubsWithRetry: (imdb) => loadSubsRef.current?.(imdb),
    };
    return () => { subsRef.current = null; };
  }, [subsRef, computeActiveCues, flashSubNote]);

  // Load saved offset from localStorage on mount / film change
  useEffect(() => {
    try {
      const saved = +(localStorage.getItem(OFFSET_KEY) || 0);
      subOffsetRef.current = saved; // set ref synchronously so first computeActiveCues is correct
      setSubOffset(saved);
    } catch { /* ignore */ }
  }, [OFFSET_KEY]);

  // Keep ref in sync with state, then recompute visible cues instantly
  useEffect(() => {
    subOffsetRef.current = subOffset;
    if (videoRef.current && subCuesRef.current.length) {
      computeActiveCues(videoRef.current.currentTime);
    }
  }, [subOffset, computeActiveCues, videoRef]);

  const nudgeSubPersist = useCallback((dir) => {
    const v = videoRef.current;
    if (!v || !subMetaRef.current) return;
    setSubOffset((o) => {
      const n = o + dir * 1;
      try { localStorage.setItem(OFFSET_KEY, String(n)); } catch { /* ignore */ }
      return n;
    });
  }, [OFFSET_KEY, videoRef]);

  // ── toggle subtitle on/off ──
  const toggleSubs = useCallback(() => {
    setSubsOn((on) => {
      const next = !on;
      if (!next) setActiveCues([]); // sembunyikan segera
      else if (videoRef.current) computeActiveCues(videoRef.current.currentTime);
      return next;
    });
  }, [computeActiveCues, videoRef]);

  // ── upload subtitle kustom (.srt) ──
  const onSubFile = useCallback((e) => {
    const f = e.target.files?.[0];
    e.target.value = ""; // izinkan pilih file sama lagi
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      const srt = String(reader.result || "");
      const blocks = parseSrt(srt);
      if (!blocks.length) { flashSubNote("File subtitle tidak valid (bukan SRT)."); return; }
      attachSubRef.current?.(blocks, f.name);
      setSubsOn(true);
      flashSubNote(`Subtitle kustom: ${f.name}`);
    };
    reader.readAsText(f);
  }, [flashSubNote]);

  const resetOffset = useCallback(() => {
    setSubOffset(0);
    try { localStorage.removeItem(OFFSET_KEY); } catch { /* ignore */ }
  }, [OFFSET_KEY]);

  return {
    subLabel, subNote, activeCues, subOffset, subsOn,
    nudgeSubPersist, toggleSubs, onSubFile, resetOffset,
  };
}
