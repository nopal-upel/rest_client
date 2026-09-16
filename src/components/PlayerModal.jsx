// Single unified player — AI auto-selects best stream, no tabs.
// Portal ke document.body: routes motion.div punya `perspective` → bikin stacking
// context sendiri, jadi modal zIndex 100 gak pernah ngalahin Navbar zIndex 50.
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { lazy, Suspense } from "react";

const EmbedPlayer = lazy(() => import("./EmbedPlayer"));

export default function PlayerModal({ movieId, imdbId, title, year, onClose, movie, type = "movie", season, episode, posterPath }) {
  const mId = movieId ?? movie?.id;
  const mImdb = imdbId ?? movie?.imdb_id;
  const mTitle = title ?? movie?.title;
  const mYear = year ?? movie?.year;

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
          zIndex: 200,
          background: "#000",
          display: "flex",
          flexDirection: "column",
          alignItems: "stretch",
          justifyContent: "flex-start",
          overflow: "hidden",
        }}
      >
        <motion.div
          initial={{ scale: 0.9, y: 20 }}
          animate={{ scale: 1, y: 0 }}
          exit={{ scale: 0.9, y: 20 }}
          transition={{ type: "spring", stiffness: 300, damping: 28 }}
          onClick={(e) => e.stopPropagation()}
          style={{
            position: "relative",
            width: "100%",
            maxWidth: "960px",
            margin: "0 auto",
            background: "#000",
            borderRadius: "0",
            overflow: "hidden",
            boxShadow: "0 24px 80px rgba(0,0,0,0.8)",
            display: "flex",
            flexDirection: "column",
          }}
        >
          {/* Header: title + close */}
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

          {/* Player — AI auto-selects best stream */}
          <Suspense fallback={<div style={{ width: "100%", aspectRatio: "16/9", display: "flex", alignItems: "center", justifyContent: "center", color: "#8f8b84", fontSize: "0.9rem" }}>{"Memuat player..."}</div>}>
            <EmbedPlayer tmdbId={mId} imdbId={mImdb} mediaType={type} season={season} episode={episode} title={mTitle} />
          </Suspense>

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
