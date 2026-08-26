// Single unified player — no tabs, no iframe sources, no ads. Netflix-style.
// Fullscreen dikelola SATU tempat: tombol di bar kontrol StreamPlayer (area video saja).
// Portal ke document.body: routes motion.div punya `perspective` → bikin stacking
// context sendiri, jadi modal zIndex 100 gak pernah ngalahin Navbar zIndex 50.
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { lazy, Suspense } from "react";

const StreamPlayer = lazy(() => import("./StreamPlayer"));
const EmbedPlayer = lazy(() => import("./EmbedPlayer"));

export default function PlayerModal({ movieId, imdbId, title, year, onClose, movie, type = "movie", season, episode, posterPath }) {
  const mId = movieId ?? movie?.id;
  const mImdb = imdbId ?? movie?.imdb_id;
  const mTitle = title ?? movie?.title;
  const mYear = year ?? movie?.year;

  const [tab, setTab] = useState("hls"); // hls | embed

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") {
        if (document.fullscreenElement) document.exitFullscreen();
        else onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return createPortal(
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 100,
          background: "rgba(0,0,0,0.85)",
          backdropFilter: "blur(8px)",
          display: "flex",
          alignItems: "flex-start", // player di atas, kaya YouTube — gak perlu scroll dulu
          justifyContent: "center",
          overflowY: "auto",
          padding: "12px",
          paddingTop: "calc(6vh + env(safe-area-inset-top, 0px))", // turunkan sedikit dari tepi atas — header ✕ gak ketutup
          paddingBottom: "calc(12px + env(safe-area-inset-bottom, 0px))",
        }}
      >
        <motion.div
          initial={{ scale: 0.9, y: 20 }}
          animate={{ scale: 1, y: 0 }}
          exit={{ scale: 0.9, y: 20 }}
          transition={{ type: "spring", stiffness: 300, damping: 28 }}
          onClick={(e) => e.stopPropagation()}
          style={{
            position: "relative", // framer-motion butuh non-static untuk hitung scroll offset
            width: "100%",
            maxWidth: "960px",
            background: "#000",
            borderRadius: "12px",
            overflow: "hidden",
            boxShadow: "0 24px 80px rgba(0,0,0,0.8)",
          }}
        >
          {/* Header: title + tabs + close */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "10px",
              padding: "10px 14px",
              background: "#141414",
            }}
          >
            <span
              style={{
                color: "#fff",
                fontSize: "0.9rem",
                fontWeight: 700,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {mTitle || "Sedang Diputar"}
            </span>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
              <button
                type="button"
                onClick={() => setTab("hls")}
                style={{
                  background: tab === "hls" ? "rgba(232,184,75,0.16)" : "none",
                  border: "1px solid rgba(255,255,255,0.18)",
                  color: tab === "hls" ? "#f2d38a" : "#999",
                  borderRadius: 999,
                  padding: "4px 12px",
                  fontSize: "0.72rem",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                HLS
              </button>
              <button
                type="button"
                onClick={() => setTab("embed")}
                title="Multi-source embed + AI picker"
                style={{
                  background: tab === "embed" ? "rgba(232,184,75,0.16)" : "none",
                  border: "1px solid rgba(255,255,255,0.18)",
                  color: tab === "embed" ? "#f2d38a" : "#999",
                  borderRadius: 999,
                  padding: "4px 12px",
                  fontSize: "0.72rem",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                🤖 Multi-Source
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup pemutar"
                style={{
                  background: "none",
                  border: "none",
                  color: "#fff",
                  fontSize: "1.2rem",
                  cursor: "pointer",
                  padding: "0 4px",
                  lineHeight: 1,
                }}
              >
                ✕
              </button>
            </div>
          </div>

          {/* Player — fullscreen ada di bar kontrol StreamPlayer (satu lokasi) */}
          {tab === "hls" ? (
          <div
            style={{
              position: "relative",
              aspectRatio: "16/9",
              background: "#000",
            }}
          >
            <Suspense fallback={<div style={{ width: "100%", aspectRatio: "16/9", display: "flex", alignItems: "center", justifyContent: "center", color: "#8f8b84", fontSize: "0.9rem" }}>{"Memuat player..."}</div>}>
              <StreamPlayer movieId={mId} imdbId={mImdb} title={mTitle} year={mYear} type={type} season={season} episode={episode} posterPath={posterPath ?? movie?.poster_path} />
            </Suspense>
          </div>
          ) : (
          <Suspense fallback={<div style={{ width: "100%", aspectRatio: "16/9", display: "flex", alignItems: "center", justifyContent: "center", color: "#8f8b84", fontSize: "0.9rem" }}>{"Memuat player..."}</div>}>
            <EmbedPlayer tmdbId={mId} imdbId={mImdb} mediaType={type} season={season} episode={episode} title={mTitle} />
          </Suspense>
          )}

          <p
            style={{
              margin: 0,
              padding: "8px 14px",
              fontSize: "0.7rem",
              color: "#666",
              background: "#141414",
            }}
          >
            Streaming bebas iklan · subtitle Indonesia otomatis · Space=play/pause · ←/→=skip 10s · F=fullscreen
          </p>
        </motion.div>
      </motion.div>
    </AnimatePresence>,
    document.body
  );
}
