// useVideoStream.js — Stream playback logic (vidsrcme source + HLS + controls state)
// Extracted from StreamPlayer.jsx (Task 3). No behavior changes.
import { useEffect, useRef, useState, useCallback } from "react";
import Hls from "hls.js";
import { track } from "../../lib/track";

const API = "/api/stream-source";
const TIERS = [2160, 1440, 1080, 720, 480, 360, 240, 144];

/* ---------- vidsrcme decrypt (same as vsdec.js) ---------- */
function b64uBytes(s) {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return u8;
}
async function decryptStreams(enc, wasmUrl) {
  const wasm = await (await fetch(wasmUrl)).arrayBuffer();
  const { instance } = await WebAssembly.instantiate(wasm, {});
  const ex = instance.exports;
  const bytes = b64uBytes(enc);
  const ptr = ex.alloc(bytes.length);
  new Uint8Array(ex.memory.buffer, ptr, bytes.length).set(bytes);
  const outLen = ex.decrypt(ptr, bytes.length);
  return new TextDecoder().decode(new Uint8Array(ex.memory.buffer, ptr + 12, outLen))
    .split("\n").filter(Boolean);
}

// Detect source quality from vidsrcme file_name
function detectSource(fileName) {
  const f = (fileName || "").toLowerCase();
  if (/hdts|telesync/.test(f)) return { code: "HDTS", label: "HDTS", color: "#fb923c" };
  if (
    /camrip|hdcam|hd[-.]cam|cam\./.test(f) ||
    (/(^|[.-])ts([.-]|$)/.test(f) && !/yts/.test(f)) ||
    /(^|[.-])hc([.-]|$)/.test(f) ||
    /workprint|dvdscr|screener|r5\b/.test(f)
  ) return { code: "CAM", label: "CAM", color: "#f87171" };
  if (/hdrip/.test(f)) return { code: "HDTS", label: "HDTS", color: "#fb923c" };
  if (/(bluray|bdrip|brrip|web-?dl|webrip|2160p|4k|1080p|720p)/.test(f)) return { code: "HD", label: "HD", color: "#4ade80" };
  if (/(dvdrip|hdtv|dvd|scr|screener)/.test(f)) return { code: "SD", label: "SD", color: "#94a3b8" };
  return null;
}

/* ---------- hls.js loader that routes CDN through the local proxy ---------- */
function makeProxyLoader() {
  const Base = Hls.DefaultConfig.loader;
  return class extends Base {
    constructor(cfg) {
      super(cfg);
      const orig = this.load.bind(this);
      this.load = (ctx, config, callbacks) => {
        if (ctx.url) {
          const p = new URL(ctx.url, window.location.origin);
          if (!p.pathname.startsWith("/api/cdn") && (p.pathname.startsWith("/pl/") || p.pathname.startsWith("/content/")))
            ctx.url = "/api/cdn" + p.pathname + p.search;
        }
        return orig(ctx, config, callbacks);
      };
    }
  };
}

export default function useVideoStream({ movieId, imdbId, title, year, type = "movie", season, episode, onError, subsRef, posterPath }) {
  const videoRef = useRef(null);
  const fsRef = useRef(null);
  const hlsRef = useRef(null);
  const lastSavedRef = useRef(0); // resume-position throttle
  const sourceTagRef = useRef(null);
  const ctlTimer = useRef(null);

  const [status, setStatus] = useState("loading");
  const [msg, setMsg] = useState("Menyiapkan pemutar…");
  const [sourceTag, setSourceTag] = useState(null);
  const [levels, setLevels] = useState([]);
  const [quality, setQuality] = useState("auto");
  const [qOpen, setQOpen] = useState(false);
  // ── custom controls state ──
  const [playing, setPlaying] = useState(false);
  const [cur, setCur] = useState(0);
  const [dur, setDur] = useState(0);
  const [muted, setMuted] = useState(false);
  const [vol, setVol] = useState(1);
  const [ctl, setCtl] = useState(true);
  const [isFs, setIsFs] = useState(false);
  const [isPip, setIsPip] = useState(false);
  // ── buffering state ──
  const [isBuffering, setIsBuffering] = useState(false);

  const mImdb = imdbId;
  const mTmdb = movieId;

  const setTag = useCallback((t) => { sourceTagRef.current = t; setSourceTag(t); }, []);
  const hideTimer = useCallback(() => { if (ctlTimer.current) clearTimeout(ctlTimer.current); }, []);
  const showCtl = useCallback(() => {
    setCtl(true); hideTimer();
    ctlTimer.current = setTimeout(() => { if (!videoRef.current?.paused) setCtl(false); }, 2800);
  }, [hideTimer]);
  const fmt = useCallback((s) => {
    if (!isFinite(s) || s < 0) s = 0;
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = Math.floor(s % 60);
    return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(sec).padStart(2, "0");
  }, []);

  // ── main load effect: source fetch → decrypt → HLS → resume → recheck ──
  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const q = mImdb ? `imdb=${mImdb}` : `tmdb=${mTmdb}`;
        const tvq = type === "tv" ? `&s=${season}&e=${episode}` : "";
        const j = await (await fetch(`${API}?type=${type}&${q}${tvq}&stream_urls`)).json();
        if (!j?.data?.stream_urls) throw new Error("Stream tidak ditemukan untuk judul ini.");
        const urls = await decryptStreams(j.data.stream_urls, j.vs.wasm_url);
        if (!urls.length) throw new Error("Gagal mendekripsi sumber stream.");
        const tag = detectSource(j.data.file_name);
        if (tag) setTag(tag);

        for (const raw of urls) {
          if (cancelled) return;
          try {
            const u = new URL(raw);
            const tok = (await (await fetch(`/api/cdn/generate.php`)).text()).trim();
            if (!tok) continue;
            const master = `${u.origin}${u.pathname}?token=${encodeURIComponent(tok)}`;
            await startHls(master);
            setStatus("ready");
            track("stream_start", { id: mImdb || mTmdb, type, host: new URL(raw).host });
            // Resume: lanjut dari posisi tersimpan (>30s lalu, <5s sebelum akhir)
            try {
              const saved = +(localStorage.getItem(`upel:resume:${mImdb || mTmdb || ""}`) || 0);
              const v = videoRef.current;
              if (saved > 30 && v && (!v.duration || saved < v.duration - 5)) {
                v.currentTime = saved;
                subsRef.current?.flashSubNote?.(`Melanjutkan dari ${fmt(saved)}`);
              }
            } catch { /* ignore */ }
            const realImdb = j.data.imdb_id || mImdb;
            if (realImdb) subsRef.current?.loadSubsWithRetry?.(realImdb);
            recheckSource();
            return;
          } catch (e) {
            setMsg(`Sumber ${new URL(raw).host} gagal, mencoba berikutnya…`);
          }
        }
        throw new Error("Semua sumber stream tidak dapat diputar.");
      } catch (e) {
        if (cancelled) return;
        setStatus("error");
        setMsg(e.message || "Terjadi kesalahan saat memuat video.");
        onError?.(e);
      }
    }

    function startHls(master) {
      return new Promise((resolve, reject) => {
        const video = videoRef.current;
        if (!video) return reject(new Error("no video"));

        // ── custom controls: ikat event video ──
        const onTime = () => {
          const ct = video.currentTime;
          setCur(ct);
          setDur(video.duration || 0);
          subsRef.current?.computeActiveCues?.(ct);
          // Resume: simpan posisi tiap ~5 detik saat playing
          if (!video.paused && ct > 30) {
            const s = Math.floor(ct);
            if (s !== lastSavedRef.current) {
              lastSavedRef.current = s;
              try {
                localStorage.setItem(`upel:resume:${mImdb || mTmdb || ""}`, String(s));
                // Lanjut Tonton: simpan metadata (dedup by TMDB id, cap 12)
                const hist = JSON.parse(localStorage.getItem("upel:history") || "[]");
                const item = {
                  id: mTmdb,
                  title: title || "",
                  type,
                  season: season || 1,
                  episode: episode || 1,
                  pos: s,
                  dur: Math.floor(video.duration || 0),
                  poster: posterPath || null,
                  ts: Date.now(),
                };
                localStorage.setItem("upel:history", JSON.stringify([item, ...hist.filter((h) => h.id !== mTmdb)].slice(0, 12)));
              } catch { /* ignore */ }
            }
          }
        };
        const onPlay = () => { setPlaying(true); setIsBuffering(false); showCtl(); track("play", { id: mImdb || mTmdb, type }); };
        const onPause = () => { setPlaying(false); setCtl(true); track("pause", { id: mImdb || mTmdb, type }); };
        const onEnded = () => track("ended", { id: mImdb || mTmdb, type });
        const onVol = () => { setMuted(video.muted); setVol(video.volume); };
        // ── buffering state events ──
        const onWaiting = () => setIsBuffering(true);
        const onStalled = () => setIsBuffering(true);
        const onSeeking = () => setIsBuffering(true);
        const onSeeked = () => { subsRef.current?.computeActiveCues?.(video.currentTime); };
        const onCanPlay = () => setIsBuffering(false);
        const onPlaying = () => setIsBuffering(false);

        video.addEventListener("timeupdate", onTime);
        video.addEventListener("play", onPlay);
        video.addEventListener("pause", onPause);
        video.addEventListener("ended", onEnded);
        video.addEventListener("volumechange", onVol);
        video.addEventListener("loadedmetadata", onTime);
        video.addEventListener("durationchange", onTime);
        video.addEventListener("waiting", onWaiting);
        video.addEventListener("stalled", onStalled);
        video.addEventListener("seeking", onSeeking);
        video.addEventListener("seeked", onSeeked);
        video.addEventListener("canplay", onCanPlay);
        video.addEventListener("playing", onPlaying);

        if (Hls.isSupported()) {
          const hls = new Hls({
            loader: makeProxyLoader(),
            enableWorker: false, // custom loader class can't cross worker boundary
            // ── Buffer optimization ──
            maxBufferLength: 60,
            maxMaxBufferLength: 120,
            maxBufferSize: 60 * 1024 * 1024,
            backBufferLength: 30,
            // ── Stall recovery ──
            nudgeOffset: 0.1,
            nudgeMaxRetry: 5,
            // ── Network resilience ──
            manifestLoadingMaxRetry: 4,
            manifestLoadingRetryDelay: 1000,
            manifestLoadingMaxRetryTimeout: 16000,
            levelLoadingMaxRetry: 4,
            levelLoadingRetryDelay: 1000,
            fragLoadingMaxRetry: 6,
            fragLoadingRetryDelay: 1000,
            fragLoadingMaxRetryTimeout: 16000,
          });
          hlsRef.current = hls;
          hls.loadSource(master);
          hls.attachMedia(video);
          hls.on(Hls.Events.MANIFEST_PARSED, () => {
            const opts = hls.levels
              .map((l, i) => ({ i, h: l.height || l.width }))
              .sort((a, b) => b.h - a.h);
            setLevels(opts);
            video.play().catch(() => {});
            resolve();
          });
          hls.on(Hls.Events.LEVEL_SWITCHED, (_, d) => {
            if (hls.currentLevel === -1) setQuality("auto");
            else {
              const h = hls.levels[d.level]?.height || 0;
              const tier = TIERS.find((t) => t <= h);
              setQuality(tier ? tier + "p" : h + "p");
            }
          });
          hls.on(Hls.Events.ERROR, (_, data) => {
            if (data.fatal) {
              if (data.type === Hls.ErrorTypes.NETWORK_ERROR && !cancelled) {
                reject(new Error("Network error"));
              }
            }
          });
        } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
          video.src = master;
          video.play().catch(() => {});
          resolve();
        } else {
          reject(new Error("HLS tidak didukung browser ini."));
        }
      });
    }

    // Source recheck: film CAM kini, nanti kalo sudah ada rip HD — update badge
    let srcTries = 0;
    function recheckSource() {
      if (cancelled || srcTries >= 4) return;
      srcTries++;
      setTimeout(async () => {
        if (cancelled) return;
        try {
          const q = mImdb ? `imdb=${mImdb}` : `tmdb=${mTmdb}`;
          const tvq = type === "tv" ? `&s=${season}&e=${episode}` : "";
          const j = await (await fetch(`${API}?type=${type}&${q}${tvq}&stream_urls`)).json();
          if (cancelled) return;
          const tag = detectSource(j?.data?.file_name);
          if (tag && (!sourceTagRef.current || (sourceTagRef.current.code === "CAM" && tag.code !== "CAM"))) {
            setTag(tag);
            if (tag.code === "HD") subsRef.current?.flashSubNote?.("Sumber HD tersedia — tutup & buka lagi untuk menonton HD.");
          }
        } catch { /* ignore */ }
      }, 120_000);
    }

    load();
    return () => {
      cancelled = true;
      hlsRef.current?.destroy();
    };
  }, [mImdb, mTmdb, type, season, episode, onError, setTag, fmt, subsRef, showCtl, title, posterPath]);

  // ── custom controls ──
  const togglePlay = useCallback(() => {
    const v = videoRef.current; if (!v) return;
    if (v.paused) v.play().catch(() => {}); else v.pause();
    showCtl();
  }, [showCtl]);
  const seekTo = useCallback((t) => {
    const v = videoRef.current; if (!v || !isFinite(t)) return;
    v.currentTime = Math.max(0, Math.min(t, v.duration || 0));
    setCur(v.currentTime);
    showCtl();
  }, [showCtl]);
  const skip = useCallback((d) => seekTo((videoRef.current?.currentTime || 0) + d), [seekTo]);
  const toggleMute = useCallback(() => {
    const v = videoRef.current; if (!v) return;
    v.muted = !v.muted; setMuted(v.muted); showCtl();
  }, [showCtl]);
  const setVolume = useCallback((x) => {
    const v = videoRef.current; if (!v) return;
    v.volume = Math.max(0, Math.min(1, x)); v.muted = v.volume === 0;
    setVol(v.volume); setMuted(v.muted); showCtl();
  }, [showCtl]);
  const toggleFullscreen = useCallback(() => {
    try {
      if (document.fullscreenElement) document.exitFullscreen();
      else fsRef.current?.requestFullscreen?.();
    } catch { /* ignore */ }
  }, []);
  const togglePip = useCallback(async () => {
    const v = videoRef.current;
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await v?.requestPictureInPicture?.();
    } catch { /* ignore */ }
  }, []);

  // ── quality selector ──
  const levelFor = useCallback((h) => levels.find((l) => l.h >= h), [levels]);
  const selectAuto = useCallback(() => {
    if (hlsRef.current) hlsRef.current.currentLevel = -1;
    setQuality("auto"); setQOpen(false);
  }, []);
  const selectLevel = useCallback((h) => {
    const hit = levelFor(h);
    if (hit && hlsRef.current) hlsRef.current.currentLevel = hit.i;
    setQuality(h + "p"); setQOpen(false);
  }, [levelFor]);
  const activeLabel = quality === "auto"
    ? "Auto"
    : (levelFor(+quality.replace("p", "")) ? quality : quality + "*");

  // ── keyboard shortcuts ──
  useEffect(() => {
    const onKey = (e) => {
      const tag = e.target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.code === "Space") {
        if (tag === "BUTTON") return;
        e.preventDefault();
        togglePlay();
      } else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        skip(e.key === "ArrowRight" ? 10 : -10);
      } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        e.preventDefault();
        const v = videoRef.current;
        if (v) setVolume(v.volume + (e.key === "ArrowUp" ? 0.1 : -0.1));
      } else if (e.key === "f" || e.key === "F") {
        toggleFullscreen();
      } else if (e.key === "m" || e.key === "M") {
        toggleMute();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [togglePlay, skip, setVolume, toggleFullscreen, toggleMute]);

  useEffect(() => {
    const onFs = () => setIsFs(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  useEffect(() => {
    const onPip = () => setIsPip(!!document.pictureInPictureElement);
    document.addEventListener("enterpictureinpicture", onPip);
    document.addEventListener("leavepictureinpicture", onPip);
    return () => {
      document.removeEventListener("enterpictureinpicture", onPip);
      document.removeEventListener("leavepictureinpicture", onPip);
    };
  }, []);

  return {
    videoRef, fsRef, hlsRef, sourceTagRef,
    status, msg, setMsg, sourceTag, levels, quality, qOpen, setQOpen,
    isBuffering, playing, cur, dur, muted, vol, ctl, isFs, isPip,
    togglePlay, seekTo, skip, toggleMute, setVolume, toggleFullscreen, togglePip,
    showCtl, fmt, levelFor, selectAuto, selectLevel, activeLabel,
  };
}
