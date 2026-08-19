// src/pages/Home.jsx — Home: HeroBanner + Lanjut Tonton + Rekomendasi + Populer ID
import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { fetchMovies, fetchTvDetail, fetchMovieDetail, imgUrl, fallbackImg } from "../api/tmdb";
import HeroBanner from "../components/HeroBanner";
import MovieRow from "../components/MovieRow";

// Tilt untuk card yang render async (ContinueCard) — VanillaTilt CDN sudah di index.html.
// Hanya aktif saat visible di viewport + tab aktif (IntersectionObserver).
const tiltIO = typeof IntersectionObserver !== "undefined" ? new IntersectionObserver(
  (entries) => {
    for (const e of entries) {
      const el = e.target;
      if (e.isIntersecting && !document.hidden) {
        if (!el.vanillaTilt && typeof window.VanillaTilt !== "undefined") {
          window.VanillaTilt.init(el, {
            max: 8, speed: 400, glare: true, "max-glare": 0.18,
            scale: 1.03, gyroscope: false,
          });
        }
      } else if (el.vanillaTilt) {
        el.vanillaTilt.destroy();
      }
    }
  },
  { rootMargin: "200px" }
) : null;

function useTiltInit() {
  useEffect(() => {
    if (typeof window.VanillaTilt === "undefined" || !tiltIO) return;
    const els = document.querySelectorAll("[data-tilt]");
    els.forEach((el) => tiltIO.observe(el));
    return () => { els.forEach((el) => { tiltIO.unobserve(el); if (el.vanillaTilt) el.vanillaTilt.destroy(); }); };
  }, []);
}

// Lanjut Tonton: row poster dari riwayat tontonan (localStorage upel:history)
function ContinueRow() {
  const [items, setItems] = useState([]);
  useTiltInit();

  useEffect(() => {
    const load = () => {
      try {
        setItems(JSON.parse(localStorage.getItem("upel:history") || "[]"));
      } catch { /* ignore */ }
    };
    load();
    window.addEventListener("storage", load);
    return () => window.removeEventListener("storage", load);
  }, []);

  if (!items.length) return null;
  const movies = items.map((it) => ({
    id: it.id,
    title: it.title,
    poster_path: it.poster,
    vote_average: 0,
    type: it.type,
    season: it.season,
    episode: it.episode,
    pos: it.pos,
    dur: it.dur || 0,
  }));

  return (
    <section style={{ marginBottom: "2.5rem", position: "relative" }}>
      <div className="row-pad" style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", paddingLeft: "2rem", paddingRight: "2rem", marginBottom: "0.9rem" }}>
        <h2 className="section-header-cinema" data-cinema-heading style={{ margin: 0 }}>{"Lanjut Tonton"}</h2>
      </div>
      <div style={{ position: "relative" }}>
        <div className="row-pad" data-cinema-stagger style={{ display: "flex", gap: "14px", overflowX: "auto", padding: "1rem 2rem 2rem", scrollbarWidth: "none" }}>
          {movies.map((m) => (
            <div key={m.id} style={{ position: "relative", flexShrink: 0, width: "clamp(110px, 28vw, 150px)" }}>
              <ContinueCard m={m} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// Card Lanjut Tonton — sama layout & style dengan MovieCard (tilt + overlay)
function ContinueCard({ m }) {
  const cardRef = useRef(null);
  const image = imgUrl(m.poster_path, "w342") || fallbackImg();
  const pct = m.dur ? Math.min(100, Math.round((m.pos / m.dur) * 100)) : 0;
  const to = m.type === "tv" ? `/tv/${m.id}` : `/movie/${m.id}`;

  // Card render async → observe langsung per-instance
  useEffect(() => {
    const el = cardRef.current;
    if (!el || !tiltIO) return;
    tiltIO.observe(el);
    return () => { tiltIO.unobserve(el); if (el.vanillaTilt) el.vanillaTilt.destroy(); };
  }, []);

  return (
    <Link to={to} style={{ display: "block", textDecoration: "none" }}>
      <div
        ref={cardRef}
        data-tilt
        data-cinema-card
        style={{ position: "relative", aspectRatio: "2/3", borderRadius: "14px", overflow: "hidden", background: "#12121a", boxShadow: "0 10px 30px rgba(0,0,0,0.55)" }}
      >
        <img src={image} alt={m.title} loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, transparent 40%, rgba(10,10,15,0.92) 100%)", pointerEvents: "none" }} />
        {m.type === "tv" && (
          <span style={{ position: "absolute", bottom: "6px", left: "6px", background: "rgba(10,10,15,0.85)", color: "#f2d38a", fontSize: "0.62rem", padding: "2px 6px", borderRadius: "5px" }}>
            {`S${m.season}:E${m.episode}`}
          </span>
        )}
        {pct > 0 && (
          <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: "4px", background: "rgba(255,255,255,0.15)" }}>
            <div style={{ width: `${pct}%`, height: "100%", background: "#e8b84b", boxShadow: "0 0 10px rgba(232,184,75,0.7)" }} />
          </div>
        )}
      </div>
      <h3 style={{ margin: "8px 2px 0", fontSize: "0.78rem", fontWeight: 500, color: "#8f8b84", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
        {m.title}
      </h3>
    </Link>
  );
}

// Rekomendasi untuk Kamu: genre dari judul terakhir di history → discover by genre
function RecommendRow() {
  const [movies, setMovies] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const hist = JSON.parse(localStorage.getItem("upel:history") || "[]");
        if (!hist.length) return;
        const last = hist[0];
        const detail = last.type === "tv" ? await fetchTvDetail(last.id) : await fetchMovieDetail(last.id);
        const gid = detail?.genres?.[0]?.id;
        if (!gid) return;
        const list = await fetchMovies({ genreId: gid, maxPages: 1 });
        setMovies(list.filter((m) => m.id !== last.id).slice(0, 12));
      } catch { /* history kosong / gagal → skip */ }
    })();
  }, []);

  if (!movies?.length) return null;
  return <MovieRow title="Rekomendasi untuk Kamu" movies={movies} kind="movie" />;
}

// Populer di Indonesia: film lokal (with_original_language=id)
function IndonesianRow() {
  const [movies, setMovies] = useState([]);

  useEffect(() => {
    fetchMovies({ originalLanguage: "id", maxPages: 1 })
      .then((list) => setMovies(list.slice(0, 12)))
      .catch(() => {});
  }, []);

  if (!movies.length) return null;
  return <MovieRow title="Populer di Indonesia" movies={movies} kind="movie" to="/category/populer-id" />;
}

export default function Home() {
  const [banner, setBanner] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const trending = await fetchMovies({ category: "trending", maxPages: 1 });
        setBanner(trending.slice(0, 5));
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  return (
    <div style={{ minHeight: "100dvh", background: "#0a0a0f" }}>
      {loading ? (
        <div
          style={{
            minHeight: "100dvh",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: "1.5rem",
          }}
        >
          <div className="loader-3d">
            <div className="ring ring-1" />
            <div className="ring ring-2" />
            <div className="ring ring-3" />
          </div>
          <motion.p
            animate={{ opacity: [0.4, 1, 0.4] }}
            transition={{ duration: 1.8, repeat: Infinity }}
            style={{ color: "#c9a96a", fontSize: "0.85rem", letterSpacing: "0.08em", textTransform: "uppercase" }}
          >
            {"Memuat film..."}
          </motion.p>
        </div>
      ) : (
        <>
          <HeroBanner movies={banner} />
          <ContinueRow />
          <RecommendRow />
          <IndonesianRow />
        </>
      )}
    </div>
  );
}
