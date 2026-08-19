// src/components/SplashScreen.jsx — Splash screen Plix (AnimatedMarqueeHero adaptasi)
// Muncul sekali per session (sessionStorage), fade out cinematic → masuk homepage.
// Poster diambil dari API TMDB trending (fetch sekali, cache di sessionStorage).
import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { fetchMovies } from "../api/tmdb";

const SESSION_KEY = "plix:splash:seen";
const POSTER_KEY = "plix:splash:posters";

// Variants fade-in spring (dari AnimatedMarqueeHero asli)
const FADE_IN = {
  hidden: { opacity: 0, y: 10 },
  show: {
    opacity: 1,
    y: 0,
    transition: { type: "spring", stiffness: 100, damping: 20 },
  },
};

export default function SplashScreen({ onDone }) {
  const reduce = useReducedMotion();
  const [posters, setPosters] = useState([]);
  const [leaving, setLeaving] = useState(false);
  const startedRef = useRef(false);

  // Ambil poster trending — cache sessionStorage supaya tidak fetch ulang
  useEffect(() => {
    let alive = true;
    (async () => {
      let imgs = [];
      try {
        const cached = sessionStorage.getItem(POSTER_KEY);
        if (cached) {
          imgs = JSON.parse(cached);
        } else {
          const movies = await fetchMovies({ category: "trending", maxPages: 1 });
          imgs = movies
            .filter((m) => m.poster_path)
            .slice(0, 12)
            .map((m) => `https://image.tmdb.org/t/p/w342${m.poster_path}`);
          if (imgs.length) sessionStorage.setItem(POSTER_KEY, JSON.stringify(imgs));
        }
      } catch {
        /* tanpa poster, splash tetap tampil dengan gradient saja */
      }
      if (alive) setPosters(imgs);
    })();
    return () => { alive = false; };
  }, []);

  // CTA → fade out cinematic → onDone
  const enter = () => {
    if (startedRef.current) return;
    startedRef.current = true;
    if (reduce) { onDone(); return; }
    setLeaving(true);
    window.setTimeout(onDone, 700);
  };

  const titleWords = "PLIX".split("");

  return (
    <motion.div
      className="splash-screen"
      initial={{ opacity: 1 }}
      animate={leaving ? { opacity: 0, scale: 1.04 } : { opacity: 1 }}
      transition={{ duration: 0.7, ease: [0.25, 0.46, 0.45, 0.94] }}
      aria-label="Selamat datang di Plix"
      role="dialog"
      aria-modal="true"
    >
      {/* Ambient background dari poster (blur) */}
      {posters.length > 0 && (
        <div className="splash-ambient" aria-hidden="true">
          {posters.slice(0, 6).map((src, i) => (
            <img key={i} src={src} alt="" />
          ))}
        </div>
      )}
      <div className="splash-veil" aria-hidden="true" />

      {/* Konten utama */}
      <div className="splash-content">
        <motion.div
          initial="hidden"
          animate="show"
          variants={FADE_IN}
          className="splash-tagline"
        >
          Selamat Datang di
        </motion.div>

        <motion.h1
          initial="hidden"
          animate="show"
          variants={{
            hidden: {},
            show: { transition: { staggerChildren: 0.12 } },
          }}
          className="splash-title"
          aria-label="PLIX"
        >
          {titleWords.map((ch, i) => (
            <motion.span key={i} variants={FADE_IN} className="splash-title-letter" aria-hidden="true">
              {ch}
            </motion.span>
          ))}
        </motion.h1>

        <motion.p
          initial="hidden"
          animate="show"
          variants={FADE_IN}
          transition={{ delay: 0.5 }}
          className="splash-desc"
        >
          Platform Streaming Film &amp; Series Indonesia
        </motion.p>

        <motion.div
          initial="hidden"
          animate="show"
          variants={FADE_IN}
          transition={{ delay: 0.6 }}
        >
          <motion.button
            whileHover={{ scale: reduce ? 1 : 1.05 }}
            whileTap={{ scale: reduce ? 1 : 0.95 }}
            onClick={enter}
            className="splash-cta"
          >
            Mulai Menonton
          </motion.button>
        </motion.div>
      </div>

      {/* Marquee poster film — CSS animation (GPU-accelerated, lebih ringan dari framer-motion) */}
      {posters.length > 0 && (
        <div className="splash-marquee" aria-hidden="true">
          <div className="splash-marquee-track">
            {[...posters, ...posters].map((src, i) => (
              <div
                key={i}
                className="splash-marquee-card"
                style={{ rotate: `${i % 2 === 0 ? -2 : 5}deg` }}
              >
                <img src={src} alt="" loading="lazy" />
              </div>
            ))}
          </div>
        </div>
      )}
    </motion.div>
  );
}
