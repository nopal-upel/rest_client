import { useEffect, useRef, useState, useCallback } from "react";
import { getSourcesForMedia } from "../utils/streamSources";
import AISubtitleService, { LANGS } from "../services/aiSubtitleService";
import {
  Robot, Gear, ArrowsOutSimple, ArrowsInSimple,
  ClosedCaptioning, LinkSimple, FileArrowUp, X, Check
} from "@phosphor-icons/react";

const subService = new AISubtitleService();

// Test source by creating a hidden iframe
const testSource = async (source) => {
  return new Promise((resolve) => {
    const iframe = document.createElement("iframe");
    iframe.src = source.url;
    iframe.style = "position:fixed;inset:0;width:100%;height:100%;border:0;opacity:0;pointer-events:none;";
    iframe.setAttribute("allow", "autoplay; encrypted-media; picture-in-picture");
    iframe.setAttribute("allowfullscreen", "");
    document.body.appendChild(iframe);

    let done = false;
    const cleanup = () => {
      if (done) return;
      done = true;
      clearTimeout(loadTimer);
      try { iframe.remove(); } catch {}
    };

    const loadTimer = setTimeout(() => {
      cleanup();
      resolve(false);
    }, 5000);

    iframe.onload = () => {
      cleanup();
      resolve(true);
    };
    iframe.onerror = () => {
      cleanup();
      resolve(false);
    };
  });
};

function qualityColor(q) {
  return q === "Tinggi" ? "#3fb26f" : q === "Sedang" ? "#d4a843" : "#c0564f";
}

const srcBtnBase = {
  display: "flex",
  alignItems: "center",
  gap: "6px",
  padding: "7px 12px",
  borderRadius: "999px",
  background: "rgba(10,10,15,0.82)",
  border: "1px solid rgba(255,255,255,0.16)",
  color: "#ece9e2",
  fontSize: "0.74rem",
  fontWeight: 600,
  cursor: "pointer",
  backdropFilter: "blur(6px)",
  transition: "all 0.2s ease",
};

export default function EmbedPlayer({ tmdbId, imdbId, mediaType = "movie", season = 1, episode = 1, title }) {
  const [active, setActive] = useState(null);
  const [aiState, setAiState] = useState({ state: "idle", message: "" });
  const [progress, setProgress] = useState({ tested: 0, total: 0 });
  const [subsOn, setSubsOn] = useState(true);
  const [cueText, setCueText] = useState("");
  const [subStatus, setSubStatus] = useState({ state: "idle", message: "Belum ada subtitle." });
  const [offset, setOffset] = useState(0);
  const [lang, setLang] = useState("id");
  const [subUrl, setSubUrl] = useState("");
  const [urlInput, setUrlInput] = useState(false);
  const [panel, setPanel] = useState(null);
  const [sourceMode, setSourceMode] = useState("auto");
  const [availableSources, setAvailableSources] = useState([]);
  const videoReadyRef = useRef(false);
  const [videoReady, setVideoReady] = useState(false);
  const fileRef = useRef(null);
  const estSec = useRef(0);
  const pickerDone = useRef(false);
  const validSources = useRef([]);
  const sourceIdx = useRef(0);
  const retryTimer = useRef(null);
  const videoContainerRef = useRef(null);
  const videoReadyTimer = useRef(null);
  const iframeLoadTimer = useRef(null);

  const loadSubs = useCallback(async (code) => {
    setSubStatus({ state: "loading", message: `Memuat subtitle ${code}…` });
    const r = await subService.loadSubtitles(tmdbId, code, mediaType, { season, episode });
    if (r) {
      setSubStatus({ state: "ok", message: `${r.cues} cue dimuat (${r.lang}).` });
      setLang(code);
    } else {
      setSubStatus((s) => ({ state: "error", message: s.message || "Subtitle tidak tersedia." }));
    }
  }, [tmdbId, mediaType, season, episode]);

  const tryServerAggregator = useCallback(async () => {
    setAiState({ state: "loading", message: "Mencari stream terbaik (server)…" });
    try {
      const params = new URLSearchParams({ type: mediaType });
      if (imdbId) params.set("imdb", imdbId);
      if (tmdbId) params.set("tmdb", tmdbId);
      if (season) params.set("s", season);
      if (episode) params.set("e", episode);
      const res = await fetch(`/api/stream-source?${params}`, { credentials: "include" });
      const data = await res.json();
      
      const sources = data?._meta?.allSources || [];
      const embedSources = sources.filter(s => s.embedUrl && s.embedUrl.startsWith("http"));
      if (embedSources.length > 0) {
        // Kumpulkan semua sumber server yang valid untuk dipilih pengguna
        const serverList = embedSources.map(s => ({
          url: s.embedUrl,
          name: `Server (${s.provider})`,
          quality: data._ai?.quality?.label || "HD",
          provider: s.provider,
        }));
        setAvailableSources(serverList);
        validSources.current = serverList;
        // Pilih yang terbaik (pertama) atau yang tersimpan sebelumnya
        const savedIdx = parseInt(localStorage.getItem(`sourceIdx_${tmdbId}_${mediaType}`) || "0");
        const idx = Math.min(savedIdx, serverList.length - 1);
        setActive(serverList[idx]);
        sourceIdx.current = idx;
        loadSubs(lang);
        return true;
      }
      
      console.warn("No embedUrl in server response, falling back to iframe sources");
    } catch (e) {
      console.warn("Server aggregator failed:", e);
    }
    return false;
  }, [mediaType, tmdbId, imdbId, season, episode, lang, loadSubs]);

  const tryIframeSources = useCallback(async () => {
    setAiState({ state: "loading", message: "Mencoba sumber embed…" });
    const list = getSourcesForMedia(mediaType, tmdbId, { season, episode });
    validSources.current = list;
    // Hanya set availableSources jika belum ada sumber server
    if (availableSources.length === 0) {
      setAvailableSources(list);
    }
    sourceIdx.current = 0;

    // Test sources sequentially without AI picker
    for (let i = 0; i < list.length; i++) {
      const src = list[i];
      setProgress({ tested: i + 1, total: list.length });
      setAiState({ state: "loading", message: `Mencoba ${src.name}…` });

      const ok = await testSource(src);
      if (ok) {
        sourceIdx.current = i;
        setActive(src);
        loadSubs(lang);
        return true;
      }
    }
    return false;
  }, [mediaType, tmdbId, season, episode, loadSubs, lang, availableSources.length]);

  const tryNextSource = useCallback(async () => {
    sourceIdx.current += 1;
    const sources = validSources.current;
    if (sourceIdx.current < sources.length) {
      const next = sources[sourceIdx.current];
      setAiState({ state: "loading", message: `Mencoba sumber berikutnya: ${next.name}…` });
      setActive(next);
      loadSubs(lang);
    } else if (sourceMode === "server") {
      // Mode server: jangan pindah ke iframe, tampilkan error
      setAiState({
        state: "error",
        message: "Tidak ada server lain yang tersedia untuk judul ini."
      });
    } else {
      // No more sources, try iframe sources
      const iframeOk = await tryIframeSources();
      if (!iframeOk) {
        setAiState({
          state: "error",
          message: "Film ini belum tersedia di sumber streaming kami. Coba cari judul lain atau laporkan ke kami."
        });
      }
    }
  }, [lang, loadSubs, tryIframeSources, sourceMode]);

  const runPicker = useCallback(async () => {
    if (pickerDone.current) return;
    pickerDone.current = true;

    if (sourceMode === "server") {
      const serverOk = await tryServerAggregator();
      if (!serverOk) {
        setAiState({
          state: "error",
          message: "Server tidak tersedia untuk judul ini. Coba pilih sumber lain."
        });
      }
      return;
    }

    if (sourceMode === "iframe") {
      const iframeOk = await tryIframeSources();
      if (!iframeOk) {
        setAiState({
          state: "error",
          message: "Semua sumber iframe gagal. Coba pilih sumber lain."
        });
      }
      return;
    }

    // mode auto: server dulu, fallback ke iframe
    const serverOk = await tryServerAggregator();
    if (serverOk) return;

    const iframeOk = await tryIframeSources();
    if (!iframeOk) {
      setAiState({
        state: "error",
        message: "Film ini belum tersedia di sumber streaming kami. Coba cari judul lain atau laporkan ke kami."
      });
    }
  }, [tryServerAggregator, tryIframeSources, sourceMode]);

  useEffect(() => {
    if (tmdbId) runPicker();
    return () => {
      clearInterval(tickRef.current);
      clearTimeout(retryTimer.current);
      clearTimeout(videoReadyTimer.current);
      clearTimeout(iframeLoadTimer.current);
      subService.reset();
      pickerDone.current = false;
    };
  }, [runPicker, tmdbId]);

  useEffect(() => {
    subService.onCueChange = (cue) => setCueText(cue?.text ?? "");
    subService.setStatusCallback(setSubStatus);
  }, []);

  useEffect(() => {
    const handleMessage = (event) => {
      
      if (!active || event.source !== document.querySelector('iframe')?.contentWindow) return;
      
      const data = event.data;
      
      if (data?.type === 'play' || data?.event === 'play' || data?.action === 'play') {
        videoReadyRef.current = true;
        setVideoReady(true);
        if (videoReadyTimer.current) clearTimeout(videoReadyTimer.current);
        setAiState({ state: "ok", message: "Sedang diputar" });
      }
      
      if (data?.type === 'ready' || data?.event === 'ready' || data?.action === 'ready') {
        videoReadyRef.current = true;
        setVideoReady(true);
        if (videoReadyTimer.current) clearTimeout(videoReadyTimer.current);
      }
    };
    
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [active]);

  const tickRef = useRef(null);
  useEffect(() => {
    tickRef.current = setInterval(() => {
      if (!active || !subsOn) return;
      estSec.current += 0.25;
      subService.updateTime(estSec.current);
    }, 250);
    return () => clearInterval(tickRef.current);
  }, [active, subsOn]);

  const applyOffset = (v) => {
    subService.setSyncOffset(v);
    setOffset(v);
  };

  const toggleFullscreen = () => {
    const el = videoContainerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen();
    }
  };

  const selectSource = (idx) => {
    const sources = availableSources.length ? availableSources : validSources.current;
    if (idx < 0 || idx >= sources.length) return;
    const next = sources[idx];
    sourceIdx.current = idx;
    try { localStorage.setItem(`sourceIdx_${tmdbId}_${mediaType}`, String(idx)); } catch {}
    setAiState({ state: "loading", message: `Memuat ${next.name}…` });
    setActive(next);
    loadSubs(lang);
  };

  const banner =
    aiState.state === "loading"
      ? { bg: "rgba(212,168,67,0.14)", border: "rgba(212,168,67,0.45)", color: "#f2d38a" }
      : aiState.state === "success"
        ? { bg: "rgba(63,178,111,0.12)", border: "rgba(63,178,111,0.4)", color: "#7fd6a4" }
        : { bg: "rgba(192,86,79,0.14)", border: "rgba(192,86,79,0.45)", color: "#e89a94" };

  const renderControlsBar = () => (
    <div style={{ 
      display: "flex", 
      alignItems: "center", 
      gap: 12, 
      flexWrap: "wrap",
      padding: "10px 12px",
      background: "var(--bg-deep-2, #0e0e15)",
      borderTop: "1px solid rgba(255,255,255,0.06)",
    }}>
      {}
      {(aiState.state === "loading" || progress.tested > 0) && (
        <div style={{ display: "inline-flex", alignItems: "center", gap: 8, background: banner.bg, border: `1px solid ${banner.border}`, color: banner.color, borderRadius: 999, padding: "5px 12px", fontSize: "0.72rem", fontWeight: 600 }}>
          <Robot weight="bold" size={14} /> {aiState.message}
          {progress.total > 0 && <span style={{ opacity: 0.75 }}>{progress.tested}/{progress.total}</span>}
        </div>
      )}

      {}
      <div style={{ flex: 1 }} />

      {}
      <div style={{ display: "flex", gap: 8 }}>
        <button 
          type="button" 
          onClick={() => setSubsOn((v) => !v)} 
          aria-pressed={subsOn} 
          title="Toggle subtitle" 
          style={{ ...srcBtnBase, opacity: subsOn ? 1 : 0.55 }}
        >
          <ClosedCaptioning weight="bold" size={14} />
        </button>
        <button 
          type="button" 
          onClick={() => setPanel(panel === "subtitle" ? null : "subtitle")} 
          title="Pengaturan subtitle" 
          style={srcBtnBase}
        >
          <Gear weight="bold" size={14} />
        </button>
        <button
          type="button"
          onClick={toggleFullscreen}
          title={document.fullscreenElement ? "Keluar fullscreen" : "Fullscreen"}
          style={srcBtnBase}
        >
          {document.fullscreenElement ? <ArrowsInSimple weight="bold" size={14} /> : <ArrowsOutSimple weight="bold" size={14} />}
        </button>
        {availableSources.length > 0 && (
          <select
            value={sourceMode}
            onChange={(e) => setSourceMode(e.target.value)}
            style={{
              ...srcBtnBase,
              background: "rgba(255,255,255,0.08)",
              cursor: "pointer",
              fontSize: "0.7rem",
            }}
            title="Pilih mode sumber"
          >
            <option value="auto">Auto</option>
            <option value="server">Server</option>
            <option value="iframe">Iframe</option>
          </select>
        )}
        {availableSources.length > 1 && (
          <select
            value={sourceIdx.current}
            onChange={(e) => selectSource(Number(e.target.value))}
            style={{
              ...srcBtnBase,
              background: "rgba(255,255,255,0.08)",
              cursor: "pointer",
              fontSize: "0.7rem",
            }}
            title="Pilih sumber streaming"
          >
            {availableSources.map((s, i) => (
              <option key={i} value={i}>{s.name}</option>
            ))}
          </select>
        )}
        {availableSources.length > 1 && (
          <button
            type="button"
            onClick={tryNextSource}
            title="Coba sumber streaming berikutnya"
            style={srcBtnBase}
          >
            Server lain
          </button>
        )}
      </div>
    </div>
  );

  const renderSubtitlePanel = () => (
    panel === "subtitle" && (
      <div style={{ 
        background: "var(--bg-deep-2, #0e0e15)", 
        border: "1px solid rgba(255,255,255,0.08)", 
        borderTop: "none",
        borderRadius: "0 0 14px 14px", 
        padding: "16px 18px" 
      }}>
        <strong style={{ color: "#faf7f0", fontSize: "0.92rem", display: "block", marginBottom: 10 }}>Bahasa Subtitle</strong>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(120px,1fr))", gap: 6, marginBottom: 16 }}>
          {LANGS.map((l) => (
            <button
              key={l.code}
              type="button"
              onClick={() => loadSubs(l.code)}
              disabled={subStatus.state === "loading"}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 7,
                justifyContent: "center",
                background: lang === l.code ? "rgba(212,168,67,0.14)" : "rgba(255,255,255,0.04)",
                border: lang === l.code ? "1px solid rgba(212,168,67,0.5)" : "1px solid rgba(255,255,255,0.09)",
                color: lang === l.code ? "#f2d38a" : "#ece9e2",
                borderRadius: 9,
                padding: "7px 8px",
                fontSize: "0.76rem",
                cursor: subStatus.state === "loading" ? "wait" : "pointer",
              }}
            >
              <span>{l.flag}</span> {l.name}
            </button>
          ))}
        </div>

        <strong style={{ color: "#faf7f0", fontSize: "0.92rem", display: "block", marginBottom: 6 }}>
          AI Sync Offset <span style={{ color: "#e8b84b" }}>{offset > 0 ? `+${offset}` : offset}s</span>
        </strong>
        <p style={{ margin: "0 0 8px", color: "#8f8b84", fontSize: "0.72rem" }}>Positif = subtitle lebih lambat · negatif = lebih cepat.</p>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 16 }}>
          {[-5, -1, -0.5, 0, 0.5, 1, 5].map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => applyOffset(v)}
              style={{
                background: offset === v ? "rgba(212,168,67,0.16)" : "rgba(255,255,255,0.05)",
                border: offset === v ? "1px solid rgba(212,168,67,0.5)" : "1px solid rgba(255,255,255,0.1)",
                color: offset === v ? "#f2d38a" : "#ece9e2",
                borderRadius: 8,
                padding: "5px 11px",
                fontSize: "0.74rem",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              {v === 0 ? "Reset" : v > 0 ? `+${v}s` : `${v}s`}
            </button>
          ))}
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
          <button type="button" onClick={() => setUrlInput((v) => !v)} style={{ ...srcBtnBase, background: "rgba(255,255,255,0.06)" }}>
            <LinkSimple weight="bold" size={14} /> Dari URL
          </button>
          <button type="button" onClick={() => fileRef.current?.click()} style={{ ...srcBtnBase, background: "rgba(255,255,255,0.06)" }}>
            <FileArrowUp weight="bold" size={14} /> Upload File
          </button>
          <input
            id="subtitle-file"
            name="subtitle-file"
            ref={fileRef}
            type="file"
            accept=".srt,.vtt,text/vtt,application/x-subrip"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const r = await subService.loadSubtitleFromFile(f);
              if (r) setSubStatus({ state: "ok", message: `${r.cues} cue dimuat dari file.` });
              e.target.value = "";
            }}
          />
        </div>
        {urlInput && (
          <div style={{ display: "flex", gap: 6, marginBottom: 10 }}>
            <input
              value={subUrl}
              onChange={(e) => setSubUrl(e.target.value)}
              placeholder="https://…/subtitle.srt"
              style={{ flex: 1, background: "rgba(0,0,0,0.35)", border: "1px solid rgba(255,255,255,0.14)", borderRadius: 8, color: "#ece9e2", padding: "7px 10px", fontSize: "0.78rem" }}
            />
            <button
              type="button"
              onClick={async () => {
                if (!subUrl.trim()) return;
                const r = await subService.loadSubtitleFromUrl(subUrl.trim());
                if (r) setSubStatus({ state: "ok", message: `${r.cues} cue dimuat dari URL.` });
              }}
              style={{ background: "rgba(212,168,67,0.14)", border: "1px solid rgba(212,168,67,0.45)", color: "#f2d38a", borderRadius: 8, padding: "6px 13px", fontSize: "0.76rem", fontWeight: 700, cursor: "pointer" }}
            >
              Muat
            </button>
          </div>
        )}
        <p style={{ margin: 0, fontSize: "0.74rem", color: subStatus.state === "error" ? "#e89a94" : subStatus.state === "ok" ? "#7fd6a4" : "#8f8b84" }}>
          {subStatus.state === "loading" && <span style={{display:"inline-flex",alignItems:"center",gap:4}}><span style={{width:12,height:12,border:"2px solid currentColor",borderTopColor:"transparent",borderRadius:"50%",animation:"spin 0.8s linear infinite"}} /></span>}
          {subStatus.state === "error" && <X weight="bold" size={12} style={{marginRight:4}} />}
          {subStatus.state === "ok" && <span style={{marginRight:4}}><Check weight="bold" size={12} color="#7fd6a4" /></span>}
          {subStatus.message}
        </p>
      </div>
    )
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", width: "100%", background: "#000", borderRadius: 14 }}>
      {}
      <div 
        ref={videoContainerRef}
        style={{ 
          position: "relative", 
          width: "100%", 
          aspectRatio: "16/9", 
          background: "#000", 
          overflow: "hidden",
          borderRadius: "14px 14px 0 0",
        }}
      >
        {active ? (
          <iframe
            key={active.url}
            src={active.url}
            title={title || "Plix player"}
            allow="autoplay; encrypted-media; fullscreen; picture-in-picture; web-share; clipboard-write"
            referrerPolicy="no-referrer-when-downgrade"
            loading="eager"
            onLoad={() => {
              
              if (iframeLoadTimer.current) clearTimeout(iframeLoadTimer.current);
              if (videoReadyTimer.current) clearTimeout(videoReadyTimer.current);
              
              videoReadyRef.current = false;
              setVideoReady(false);
              setAiState({ state: "ok", message: "Memuat player…" });

              // Jangan auto-ganti source - banyak embed player tidak kirim postMessage 'play'/'ready'
              // Biarkan user manual pilih source lain via dropdown jika tidak jalan
              iframeLoadTimer.current = setTimeout(() => {
                setAiState({ state: "ok", message: "Siap diputar. Jika tidak jalan, pilih server lain di dropdown." });
              }, 1500);
            }}
            onError={() => {
              if (iframeLoadTimer.current) clearTimeout(iframeLoadTimer.current);
              if (videoReadyTimer.current) clearTimeout(videoReadyTimer.current);
              setAiState({ state: "error", message: "Gagal memuat player. Coba pilih server lain." });
            }}
            style={{ position: "absolute", inset: 0, width: "100%", height: "100%", border: 0 }}
          />
        ) : (
          <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 14 }}>
            <div style={{ width: 46, height: 46, borderRadius: "50%", border: "3px solid rgba(232,184,75,0.18)", borderTopColor: "#e8b84b", animation: "sp-dspin 1s linear infinite" }} />
            <span style={{ color: "#c9a96a", fontSize: "0.8rem" }}>{aiState.message || "Menyiapkan player…"}</span>
          </div>
        )}

        {}
        {active && subsOn && cueText && (
          <div
            style={{
              position: "absolute",
              bottom: 10,
              left: "50%",
              transform: "translateX(-50%)",
              zIndex: 4,
              maxWidth: "80%",
              textAlign: "center",
              background: "rgba(0,0,0,0.72)",
              color: "#fff",
              padding: "6px 14px",
              borderRadius: 8,
              fontSize: "clamp(0.85rem, 2vw, 1.15rem)",
              lineHeight: 1.45,
              whiteSpace: "pre-line",
              textShadow: "0 1px 3px rgba(0,0,0,0.9)",
              animation: "sp-sub-fade 0.25s ease",
              pointerEvents: "none",
            }}
          >
            {cueText}
          </div>
        )}
      </div>

      {}
      {renderControlsBar()}

      {}
      {renderSubtitlePanel()}
    </div>
  );
}
