
import { useEffect, useState, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence, useScroll, useTransform } from "motion/react";
import { backdropUrl, fetchTrailer } from "../api/tmdb";
import PlayerModal from "./PlayerModal";
import TrailerCover from "./TrailerCover";
import { Play, Info, Star } from "@phosphor-icons/react";
import HeroSkeleton from "./HeroSkeleton";
function useStreamPrewarm() {
  const timeoutRef = useRef(null);
  const prewarmedRef = useRef(new Set());
  
  const prewarm = useCallback((movieId, imdbId, title, year, type) => {
    if (!movieId || prewarmedRef.current.has(movieId)) return;
    
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => {
      prewarmedRef.current.add(movieId);
      fetch("/api/stream-prewarm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, imdb: imdbId, tmdb: movieId, title, year }),
        keepalive: true,
      }).catch(() => {});
    }, 300);
  }, []);
  
  const cancelPrewarm = useCallback(() => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
  }, []);
  
  return { prewarm, cancelPrewarm };
}

export default function HeroBanner({ movies, skeleton = false }) {
  const navigate = useNavigate();
  const [idx, setIdx] = useState(0);
  const [playing, setPlaying] = useState(null);
  const [trailers, setTrailers] = useState({});
  const heroRef = useRef(null);
  const { prewarm, cancelPrewarm } = useStreamPrewarm();
  if (skeleton) {
    return <HeroSkeleton />;
  }

  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"],
  });
  const bgY = useTransform(scrollYProgress, [0, 1], ["0%", "22%"]);
  const bgScale = useTransform(scrollYProgress, [0, 1], [1, 1.12]);
  const contentY = useTransform(scrollYProgress, [0, 1], ["0%", "60%"]);
  const contentOpacity = useTransform(scrollYProgress, [0, 0.7], [1, 0]);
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
    <div
      ref={heroRef}
      style={{ position: "relative", minHeight: "100dvh", overflow: "hidden" }}
    >
      <AnimatePresence mode="wait">
        <motion.div
          key={m.id}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.9 }}
          style={{ position: "absolute", inset: 0 }}
        >
          {}
          <motion.div
            className="hero-parallax"
            style={{ position: "absolute", inset: "-6% 0", y: bgY, scale: bgScale }}
          >
            {trailer ? (
              <TrailerCover src={trailer} title={m.title} />
            ) : (
              <img
                src={backdrop}
                alt={m.title}
                style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "top" }}
              />
            )}
          </motion.div>
          {}
          <div
            style={{
              position: "absolute",
              inset: 0,
              background:
                "linear-gradient(180deg, rgba(10,10,15,0.5) 0%, rgba(10,10,15,0.15) 40%, rgba(10,10,15,0.85) 75%, #0a0a0f 100%)",
            }}
          />
          <div className="hero-vignette-cinema" style={{ position: "absolute", inset: 0 }} />
          {}
          <div className="hero-grain" aria-hidden="true" style={{ position: "absolute", inset: 0 }} />
        </motion.div>
      </AnimatePresence>

      {}
      <motion.div
        key={`content-${m.id}`}
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8, delay: 0.2 }}
        className="hero-content"
        style={{
          position: "absolute",
          bottom: "20%",
          left: "2rem",
          right: "2rem",
          maxWidth: "1400px",
          margin: "0 auto",
          padding: "0",
          zIndex: 5,
          y: contentY,
          opacity: contentOpacity,
        }}
      >
        <div style={{ maxWidth: "560px", marginLeft: 0 }}>
          <h1
            className="typography-display"
            data-hero-split={m.title}
            style={{
              color: "#FAF7F0",
              marginBottom: "14px",
              textShadow: "0 2px 24px rgba(0,0,0,0.7)",
              display: "-webkit-box",
              WebkitLineClamp: 2,
              WebkitBoxOrient: "vertical",
              overflow: "hidden",
            }}
          >
            {m.title}
          </h1>
          <div style={{ display: "flex", gap: "10px", alignItems: "center", marginBottom: "12px", flexWrap: "wrap" }}>
            {m.vote_average > 0 && (
              <span className="rating-badge-cinema" style={{ fontSize: "0.95rem", display: "flex", alignItems: "center", gap: "4px" }}>
                <Star weight="bold" size={14} color="#f2d38a" />
                {(m.vote_average ?? 0).toFixed(1)}
              </span>
            )}
            {m.year && <span style={{ color: "#8f8b84", fontSize: "0.9rem" }}>{m.year}</span>}
            {m.genres?.slice(0, 3).map((g) => (
              <span key={g.id} className="genre-pill-cinema" style={{ fontSize: "0.8rem" }}>
                {g.name}
              </span>
            ))}
          </div>
          {m.overview && (
            <p
              style={{
                color: "#c9c5bc",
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
              {m.overview.split(' ').slice(0, 20).join(' ')}{m.overview.split(' ').length > 20 ? '…' : ''}
            </p>
          )}

          <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
            <motion.button
              whileHover={{ scale: 1.05, y: -2 }}
              whileTap={{ scale: 0.94 }}
              onClick={() => setPlaying(m)}
              onMouseEnter={() => prewarm(m.id, m.imdb_id, m.title, m.year, "movie")}
              onMouseLeave={cancelPrewarm}
              className="play-btn"
              style={{ display: "flex", alignItems: "center", gap: "8px" }}
            >
              <Play weight="bold" size={18} color="#f2d38a" />
              <span>Putar</span>
            </motion.button>
            <motion.button
              whileHover={{ scale: 1.05, y: -2 }}
              whileTap={{ scale: 0.94 }}
              onClick={() => navigate(`/movie/${m.id}`)}
              className="btn-glass"
              style={{ display: "flex", alignItems: "center", gap: "8px" }}
            >
              <Info weight="bold" size={18} color="#f2d38a" />
              <span>Info Lainnya</span>
            </motion.button>
          </div>
        </div>
      </motion.div>

      {}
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
                background: i === idx ? "#e8b84b" : "rgba(255,255,255,0.25)",
                cursor: "pointer",
                transition: "all 0.3s ease",
              }}
            />
          ))}
        </div>
      )}

      {}
      {playing && <PlayerModal movie={playing} onClose={() => setPlaying(null)} />}
    </div>
  );
}
