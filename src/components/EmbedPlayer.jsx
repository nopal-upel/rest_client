// EmbedPlayer.jsx — AI auto-selects best stream, no source selector UI.
// Subtitle overlay remains functional.
import { useEffect, useRef, useState, useCallback } from "react";
import { getSourcesForMedia } from "../utils/streamSources";
import AIStreamPicker from "../services/aiStreamPicker";
import AISubtitleService, { LANGS } from "../services/aiSubtitleService";

const picker = new AIStreamPicker();
const subService = new AISubtitleService();

function qualityColor(q) {
  return q === "Tinggi" ? "#3fb26f" : q === "Sedang" ? "#d4a843" : "#c0564f";
}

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
  const [panel, setPanel] = useState(null); // null | "subtitle"
  const fileRef = useRef(null);
  const estSec = useRef(0);
  const pickerDone = useRef(false);
  const validSources = useRef([]); // all valid sources sorted by score
  const sourceIdx = useRef(0); // current index in validSources
  const retryTimer = useRef(null);

  // ── Fallback: try next source if current fails ──
  const tryNextSource = useCallback(() => {
    if (retryTimer.current) return; // already retrying
    retryTimer.current = setTimeout(() => {
      retryTimer.current = null;
    }, 3000); // debounce 3s

    const sources = validSources.current;
    const nextIdx = sourceIdx.current + 1;
    if (nextIdx < sources.length) {
      sourceIdx.current = nextIdx;
      const next = sources[nextIdx];
      setAiState({ state: "loading", message: `Mencoba sumber berikutnya: ${next.name}…` });
      setActive(next);
      loadSubs(lang);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang]);

  // ── AI picker: auto-select best source on mount ──
  const runPicker = useCallback(async () => {
    if (pickerDone.current) return;
    pickerDone.current = true;
    const list = getSourcesForMedia(mediaType, tmdbId, { season, episode });
    setAiState({ state: "loading", message: "AI sedang menguji semua sumber…" });
    picker.setStatusCallback(setAiState);
    const result = await picker.pickBestSource(list, setProgress);
    if (result) {
      validSources.current = result.all;
      sourceIdx.current = 0;
      setActive(result.best);
      loadSubs(lang);
    } else {
      setAiState({ state: "error", message: "Tidak ada sumber yang bisa dipakai." });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mediaType, tmdbId, season, episode]);

  useEffect(() => {
    if (tmdbId) runPicker();
    return () => {
      clearInterval(tickRef.current);
      clearTimeout(retryTimer.current);
      subService.reset();
      pickerDone.current = false; // allow re-pick when remounted
    };
  }, [runPicker, tmdbId]);

  // ── Subtitle ──
  const loadSubs = async (code) => {
    setSubStatus({ state: "loading", message: `Memuat subtitle ${code}…` });
    const r = await subService.loadSubtitles(tmdbId, code, mediaType, { season, episode });
    if (r) {
      setSubStatus({ state: "ok", message: `${r.cues} cue dimuat (${r.lang}).` });
      setLang(code);
    } else {
      setSubStatus((s) => ({ state: "error", message: s.message || "Subtitle tidak tersedia." }));
    }
  };

  useEffect(() => {
    subService.onCueChange = (cue) => setCueText(cue?.text ?? "");
    subService.setStatusCallback(setSubStatus);
  }, []);

  // ── Estimasi waktu video (iframe cross-origin tak bisa dibaca) ──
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

  const srcBtn = {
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
  };

  const banner =
    aiState.state === "loading"
      ? { bg: "rgba(212,168,67,0.14)", border: "rgba(212,168,67,0.45)", color: "#f2d38a" }
      : aiState.state === "success"
        ? { bg: "rgba(63,178,111,0.12)", border: "rgba(63,178,111,0.4)", color: "#7fd6a4" }
        : { bg: "rgba(192,86,79,0.14)", border: "rgba(192,86,79,0.45)", color: "#e89a94" };

  return (
    <div>
      {/* Player area */}
      <div style={{ position: "relative", width: "100%", aspectRatio: "16/9", background: "#000", overflow: "hidden" }}>
        {active ? (
          <iframe
            key={active.url}
            src={active.url}
            title={title || "Plix player"}
            allow="autoplay; encrypted-media; fullscreen; picture-in-picture; web-share"
            referrerPolicy="no-referrer-when-downgrade"
            loading="eager"
            onError={() => tryNextSource()}
            style={{ position: "absolute", inset: 0, width: "100%", height: "100%", border: 0 }}
          />
        ) : (
          <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 14 }}>
            <div style={{ width: 46, height: 46, borderRadius: "50%", border: "3px solid rgba(232,184,75,0.18)", borderTopColor: "#e8b84b", animation: "sp-dspin 1s linear infinite" }} />
            <span style={{ color: "#c9a96a", fontSize: "0.8rem" }}>{aiState.message || "Menyiapkan player…"}</span>
          </div>
        )}

        {/* Banner status AI */}
        {(aiState.state === "loading" || progress.tested > 0) && (
          <div style={{ position: "absolute", top: 10, left: 10, right: 10, zIndex: 5, pointerEvents: "none" }}>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 8, background: banner.bg, border: `1px solid ${banner.border}`, color: banner.color, borderRadius: 999, padding: "5px 12px", fontSize: "0.72rem", fontWeight: 600 }}>
              🤖 {aiState.message}
              {progress.total > 0 && <span style={{ opacity: 0.75 }}>{progress.tested}/{progress.total}</span>}
            </div>
          </div>
        )}

        {/* Overlay subtitle */}
        {subsOn && cueText && (
          <div
            style={{
              position: "absolute",
              bottom: 60,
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

        {/* Kontrol hover pojok kanan bawah */}
        <div className="ep-controls" style={{ position: "absolute", right: 12, bottom: 12, zIndex: 6, display: "flex", gap: 8 }}>
          <button type="button" onClick={() => setSubsOn((v) => !v)} aria-pressed={subsOn} title="Toggle subtitle" style={{ ...srcBtn, opacity: subsOn ? 1 : 0.55 }}>
            CC
          </button>
          <button type="button" onClick={() => setPanel(panel === "subtitle" ? null : "subtitle")} title="Pengaturan subtitle" style={srcBtn}>
            ⚙️
          </button>
        </div>
      </div>

      {/* Panel subtitle controls */}
      {panel === "subtitle" && (
        <div style={{ marginTop: 12, background: "var(--bg-deep-2,#0e0e15)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 14, padding: "16px 18px" }}>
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
            <button type="button" onClick={() => setUrlInput((v) => !v)} style={{ ...srcBtn, background: "rgba(255,255,255,0.06)" }}>
              🔗 Dari URL
            </button>
            <button type="button" onClick={() => fileRef.current?.click()} style={{ ...srcBtn, background: "rgba(255,255,255,0.06)" }}>
              📁 Upload File
            </button>
            <input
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
            {subStatus.state === "loading" ? "⏳ " : subStatus.state === "error" ? "✕ " : subStatus.state === "ok" ? "✓ " : ""}
            {subStatus.message}
          </p>
        </div>
      )}
    </div>
  );
}
