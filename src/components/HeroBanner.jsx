// src/components/HeroBanner.jsx
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { backdropUrl, fetchTrailer } from "../api/tmdb";
import PlayerModal from "./PlayerModal";
import TrailerCover from "./TrailerCover";

export default function HeroBanner({ movies }) {
  const navigate = useNavigate();
  const [idx, setIdx] = useState(0);
  const [playing, setPlaying] = useState(null);
  const [trailers, setTrailers] = useState({});

  // Ambil cuplikan trailer YT untuk tiap film slide — paralel, tidak serial
  useEffect(() => {
    let alive = true;
    (async () => {
      const ids = movies.slice(0, 5).map((m) => m.id);
      const results = await Promise.allSettled(ids.map((id) => fetchTrailer(id)));
      if (!alive) return;
      const map = {};
      ids.forEach((id, i) => {
        if (results[i].status === "fulfilled" && results[i].value) map[id] = results[i].value;
      });
      setTrailers(map);
    })();
    return () => { alive = false; };
  }, [movies]);

  useEffect(() => {
    if (movies.length < 2) return;
    const t = setInterval(() => setIdx((i) => (i + 1) % movies.length), 8000);
    return () => clearInterval(t);
  }, [movies.length]);

  const m = movies[idx];
  if (!m) return null;

  const backdrop = backdropUrl(m.backdrop_path) || backdropUrl(m.poster_path);
  const trailer = trailers[m.id];

  return (
    <div style={{ position: "relative", height: "85vh", minHeight: "520px", overflow: "hidden" }}>
      <AnimatePresence mode="wait">
        <motion.div
          key={m.id}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.9 }}
          style={{ position: "absolute", inset: 0 }}
        >
          {/* Cuplikan trailer YT — clean & full, fallback foto jika belum siap */}
          {trailer ? (
            <TrailerCover src={trailer} title={m.title} />
          ) : (
            <img
              src={backdrop}
              alt={m.title}
              style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "top" }}
            />
          )}
          {/* Movie Gather olive-moss vignette + fades */}
          <div
            style={{
              position: "absolute",
              inset: 0,
              background:
                "linear-gradient(180deg, rgba(8,17,17,0.45) 0%, rgba(39,43,32,0.15) 40%, rgba(8,17,17,0.82) 75%, #081111 100%)",
            }}
          />
          <div className="hero-vignette-cinema" style={{ position: "absolute", inset: 0 }} />
        </motion.div>
      </AnimatePresence>

      {/* Content */}
      <motion.div
        key={`content-${m.id}`}
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8, delay: 0.2 }}
        style={{
          position: "absolute",
          bottom: "22%",
          left: 0,
          right: 0,
          maxWidth: "1400px",
          margin: "0 auto",
          padding: "0 2rem",
          zIndex: 5,
        }}
      >
        <div style={{ maxWidth: "560px" }}>
          <h1
            className="typography-display"
            style={{
              color: "#F7F6EF",
              marginBottom: "12px",
              textShadow: "0 2px 20px rgba(0,0,0,0.6)",
            }}
          >
            {m.title}
          </h1>
          <div style={{ display: "flex", gap: "10px", alignItems: "center", marginBottom: "12px", flexWrap: "wrap" }}>
            {m.vote_average > 0 && (
              <span className="rating-badge-cinema" style={{ fontSize: "0.95rem" }}>
                ★ {(m.vote_average ?? 0).toFixed(1)}
              </span>
            )}
            {m.year && <span style={{ color: "#A7A99E", fontSize: "0.9rem" }}>{m.year}</span>}
            {m.genres?.slice(0, 3).map((g) => (
              <span key={g.id} className="genre-pill-cinema" style={{ fontSize: "0.8rem" }}>
                {g.name}
              </span>
            ))}
          </div>
          {m.overview && (
            <p
              style={{
                color: "#C9CBC0",
                fontSize: "0.95rem",
                lineHeight: 1.6,
                marginBottom: "1.5rem",
                display: "-webkit-box",
                WebkitLineClamp: 3,
                WebkitBoxOrient: "vertical",
                overflow: "hidden",
                textShadow: "0 1px 8px rgba(0,0,0,0.7)",
              }}
            >
              {m.overview}
            </p>
          )}

          <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
            <motion.button
              whileHover={{ scale: 1.06, y: -2 }}
              whileTap={{ scale: 0.94 }}
              onClick={() => setPlaying(m)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "9px",
                padding: "0.72rem 2rem",
                borderRadius: "999px",
                border: "1px solid rgba(255,255,255,0.35)",
                background: "transparent",
                color: "#F7F6EF",
                fontWeight: 700,
                fontSize: "0.95rem",
                cursor: "pointer",
              }}
            >
              <span style={{ display: "flex", width: "26px", height: "26px", borderRadius: "50%", background: "rgba(255,255,255,0.25)", alignItems: "center", justifyContent: "center", fontSize: "0.65rem" }}>▶</span>
              {"Putar"}
            </motion.button>
            <motion.button
              whileHover={{ scale: 1.06, y: -2 }}
              whileTap={{ scale: 0.94 }}
              onClick={() => navigate(`/movie/${m.id}`)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "9px",
                padding: "0.75rem 1.7rem",
                borderRadius: "999px",
                border: "1px solid rgba(255,255,255,0.25)",
                background: "rgba(24,27,25,0.55)",
                backdropFilter: "blur(14px)",
                WebkitBackdropFilter: "blur(14px)",
                color: "#EFEEE6",
                fontWeight: 700,
                fontSize: "0.95rem",
                cursor: "pointer",
              }}
            >
              {"Info Lainnya"}
            </motion.button>
          </div>
        </div>
      </motion.div>

      {/* Dots — Movie Gather: kiri-bawah */}
      {movies.length > 1 && (
        <div
          style={{
            position: "absolute",
            bottom: "12%",
            left: "2rem",
            display: "flex",
            gap: "6px",
            zIndex: 5,
          }}
        >
          {movies.map((x, i) => (
            <button
              key={x.id}
              onClick={() => setIdx(i)}
              aria-label={`Slide ${i + 1}`}
              style={{
                width: i === idx ? "22px" : "10px",
                height: "3px",
                borderRadius: "2px",
                border: "none",
                background: i === idx ? "#B0B4A0" : "rgba(255,255,255,0.3)",
                cursor: "pointer",
                transition: "all 0.3s ease",
              }}
            />
          ))}
        </div>
      )}

      {/* Streaming player */}
      {playing && <PlayerModal movie={playing} onClose={() => setPlaying(null)} />}
    </div>
  );
}
