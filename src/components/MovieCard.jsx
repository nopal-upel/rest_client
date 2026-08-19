// src/components/MovieCard.jsx
import { Link } from "react-router-dom";
import { useEffect, useRef } from "react";
import { imgUrl, fallbackImg } from "../api/tmdb";

const gsap = window.gsap;
const TILT_SCRIPT = "https://cdn.jsdelivr.net/npm/vanilla-tilt@1.8.1/dist/vanilla-tilt.min.js";
const REDUCE = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* Minimal TMDB genre lookup -- list endpoints only return genre_ids */
const GENRE_MAP = {
  28: "Action", 12: "Adventure", 16: "Animation", 35: "Comedy",
  80: "Crime", 99: "Documentary", 18: "Drama", 10751: "Family",
  14: "Fantasy", 36: "History", 27: "Horror", 10402: "Music",
  9648: "Mystery", 10749: "Romance", 878: "Sci-Fi", 53: "Thriller",
  10752: "War", 37: "Western", 10759: "Action", 10762: "Kids",
  10765: "Sci-Fi", 10768: "War", 10770: "TV Movie",
};

// VanillaTilt — hanya aktif saat card visible di viewport (IntersectionObserver).
// Tilt di-destroy saat keluar viewport atau tab hidden: hemat CPU/GPU.
const tiltIO = typeof IntersectionObserver !== "undefined" ? new IntersectionObserver(
  (entries) => {
    for (const e of entries) {
      const el = e.target;
      if (e.isIntersecting && !document.hidden) {
        if (!el.vanillaTilt && typeof window.VanillaTilt !== "undefined") {
          window.VanillaTilt.init(el, {
            max: 8, speed: 400, glare: true, "max-glare": 0.18,
            scale: 1, gyroscope: false,
          });
        }
      } else if (el.vanillaTilt) {
        el.vanillaTilt.destroy();
      }
    }
  },
  { rootMargin: "200px" }
) : null;

function useVanillaTilt(ref, enabled) {
  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled || !tiltIO) return;
    const init = () => {
      if (!ref.current || typeof window.VanillaTilt === "undefined" || el.vanillaTilt) return;
      window.VanillaTilt.init(ref.current, {
        max: 8, speed: 400, glare: true, "max-glare": 0.18,
        scale: 1, gyroscope: false,
      });
    };
    if (typeof window.VanillaTilt !== "undefined") {
      tiltIO.observe(el);
      return () => { tiltIO.unobserve(el); if (el.vanillaTilt) el.vanillaTilt.destroy(); };
    }
    const s = document.createElement("script");
    s.src = TILT_SCRIPT;
    s.async = true;
    s.onload = () => { tiltIO.observe(el); init(); };
    document.head.appendChild(s);
    return () => { s.remove(); tiltIO.unobserve(el); if (el.vanillaTilt) el.vanillaTilt.destroy(); };
  }, [ref, enabled]);
}

function MovieCard({ movie, kind = "movie" }) {
  const wrapRef = useRef(null);
  const cardRef = useRef(null);
  const imgRef = useRef(null);
  const infoRef = useRef(null);
  const glowRef = useRef(null);

  useVanillaTilt(cardRef, true);

  /* GSAP hover: scale, darken, info reveal, ambient glow */
  useEffect(() => {
    if (REDUCE || !gsap) return;
    const card = cardRef.current;
    const img = imgRef.current;
    const info = infoRef.current;
    const glow = glowRef.current;
    if (!card || !img || !info) return;

    let active = false;
    const enter = () => {
      active = true;
      gsap.to(wrapRef.current, { scale: 1.08, duration: 0.45, ease: "power2.out" });
      gsap.to(img, { filter: "brightness(0.35)", duration: 0.4, ease: "power2.out" });
      gsap.to(info, { clipPath: "inset(0% 0 0% 0)", opacity: 1, y: 0, duration: 0.4, ease: "power2.out", delay: 0.05 });
      if (glow) gsap.to(glow, { opacity: 1, scale: 1, duration: 0.5, ease: "power2.out" });
    };
    const leave = () => {
      active = false;
      gsap.to(wrapRef.current, { scale: 1, duration: 0.5, ease: "power3.inOut" });
      gsap.to(img, { filter: "brightness(1)", duration: 0.45, ease: "power3.inOut" });
      gsap.to(info, { clipPath: "inset(100% 0 0% 0)", opacity: 0, y: 14, duration: 0.3, ease: "power3.inOut" });
      if (glow) gsap.to(glow, { opacity: 0, scale: 0.92, duration: 0.45, ease: "power3.inOut" });
    };

    card.addEventListener("mouseenter", enter);
    card.addEventListener("mouseleave", leave);
    return () => {
      card.removeEventListener("mouseenter", enter);
      card.removeEventListener("mouseleave", leave);
      if (active) {
        gsap.set(wrapRef.current, { scale: 1 });
        gsap.set(img, { filter: "none" });
      }
    };
  }, []);

  if (!movie) return null;
  const image = imgUrl(movie.poster_path, "w342") || fallbackImg();
  const to = kind === "tv" ? `/tv/${movie.id}` : `/movie/${movie.id}`;
  const genreId = movie.genre_ids?.[0];
  const genre = genreId ? (movie.genres?.[0]?.name || GENRE_MAP[genreId]) : null;

  return (
    <div
      ref={wrapRef}
      data-cinema-card
      className="cinema-card-wrap"
      style={{ position: "relative", width: "100%", flexShrink: 0, cursor: "pointer" }}
    >
      {/* Ambient glow -- blurred poster behind card */}
      <div ref={glowRef} className="card-ambient-glow" aria-hidden="true">
        <img src={image} alt="" loading="lazy" />
      </div>

      <Link to={to} style={{ display: "block", textDecoration: "none" }}>
        <div ref={cardRef} data-tilt className="cinema-card" style={{ aspectRatio: "2/3" }}>
          {/* Film grain texture */}
          <div className="card-grain" aria-hidden="true" />

          {/* Poster */}
          <img ref={imgRef} src={image} alt={movie.title} loading="lazy" className="card-poster" />

          {/* Play button -- center, pulse animation */}
          <div className="card-play-btn" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="currentColor" width="28" height="28">
              <path d="M8 5v14l11-7z" />
            </svg>
          </div>

          {/* Info panel -- clip-path reveal from bottom */}
          <div ref={infoRef} className="card-info-panel">
            <div className="card-info-meta">
              {movie.vote_average > 0 && (
                <span className="card-info-rating">★ {(movie.vote_average ?? 0).toFixed(1)}</span>
              )}
              {movie.year && <span className="card-info-year">{movie.year}</span>}
            </div>
            <h3 className="card-info-title">{movie.title}</h3>
            {genre && <span className="genre-pill-cinema">{genre}</span>}
          </div>
        </div>
      </Link>

      {/* Title below card */}
      <h3 className="card-title-below">{movie.title}</h3>
    </div>
  );
}

export default MovieCard;
