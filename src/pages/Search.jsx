
import { useEffect, useState, useRef, useCallback } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { fetchMultiSearch, imgUrl, fallbackImg } from "../api/tmdb";
import MovieCard from "../components/MovieCard";
import { motion } from "motion/react";
import { ErrorBoundarySection } from "../components/ErrorBoundarySection";

const FALLBACK_IMG = fallbackImg();

export default function Search() {
  const [searchParams] = useSearchParams();
  const query = searchParams.get("q") || "";
  const [data, setData] = useState({ movie: [], tv: [], person: [] });
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState("movie");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const sentinelRef = useRef(null);
  const seenRef = useRef({ movie: new Set(), tv: new Set(), person: new Set() });
  useEffect(() => {
    setData({ movie: [], tv: [], person: [] });
    setPage(1);
    setTotalPages(1);
    setHasMore(false);
    seenRef.current = { movie: new Set(), tv: new Set(), person: new Set() };
    if (!query.trim()) return;
    let alive = true;
    (async () => {
      setLoading(true);
      try {
        const first = await fetchMultiSearch({ query: query.trim(), page: 1 });
        if (!alive) return;
        const seen = seenRef.current;
        for (const key of ["movie", "tv", "person"]) {
          (first[key] || []).forEach((m) => seen[key].add(m.id));
        }
        setData({ movie: first.movie, tv: first.tv, person: first.person });
        setTotalPages(first.totalPages || 1);
        setHasMore((first.totalPages || 1) > 1);
      } catch (err) {
        console.error("Search:", err);
        if (alive) setData({ movie: [], tv: [], person: [] });
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [query]);
  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const next = page + 1;
      const g = await fetchMultiSearch({ query: query.trim(), page: next });
      const seen = seenRef.current;
      const merged = { movie: [...data.movie], tv: [...data.tv], person: [...data.person] };
      for (const key of ["movie", "tv", "person"]) {
        const fresh = (g[key] || []).filter((m) => !seen[key].has(m.id));
        fresh.forEach((m) => seen[key].add(m.id));
        merged[key] = [...merged[key], ...fresh];
      }
      setData(merged);
      setPage(next);
      setHasMore(next < (g.totalPages || 1));
    } catch (err) {
      console.error("Search loadMore:", err);
    } finally {
      setLoadingMore(false);
    }
  }, [page, hasMore, loadingMore, data, query]);

  useEffect(() => {
    if (!hasMore) return;
    const el = sentinelRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) loadMore();
      },
      { rootMargin: "600px" }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [hasMore, loadMore]);

  const total = data.movie.length + data.tv.length + data.person.length;
  const tabsList = [
    { key: "movie", label: `Film (${data.movie.length})` },
    { key: "tv", label: `Serial TV (${data.tv.length})` },
    { key: "person", label: `Pemeran & Kru (${data.person.length})` },
  ];

  return (
    <div style={{ paddingTop: "100px", minHeight: "100dvh", background: "var(--bg-deep)", color: "var(--text-bright)" }}>
      <div className="app-container" style={{ paddingTop: "2rem", paddingBottom: "4rem" }}>
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          {query && (
            <p style={{ color: "#8f8b84", marginBottom: "1.5rem" }}>
              {total === 0 && !loading ? "Tidak ada hasil untuk " : "Hasil untuk "}
              <strong style={{ color: "#FAF7F0" }}>"{query}"</strong>
              {total > 0 && ` — ${total} hasil`}
            </p>
          )}

          {}
          {total > 0 && (
            <div style={{ display: "flex", gap: "0.5rem", marginBottom: "1.5rem", flexWrap: "wrap" }}>
              {tabsList.map((t) => (
                <button
                  key={t.key}
                  onClick={() => setTab(t.key)}
                  style={{
                    padding: "0.45rem 1.1rem",
                    borderRadius: "999px",
                    border: tab === t.key ? "1px solid #e8b84b" : "1px solid rgba(232,184,75,0.2)",
                    background: tab === t.key ? "rgba(232,184,75,0.25)" : "transparent",
                    color: tab === t.key ? "#FAF7F0" : "#8f8b84",
                    fontSize: "0.82rem",
                    fontWeight: 600,
                    cursor: "pointer",
                    transition: "all 0.2s ease",
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>
          )}

          {}
          {tab !== "person" && data[tab].length > 0 && (
            <ErrorBoundarySection
              sectionName={`search-${tab}`}
              errorTitle="Gagal Memuat Hasil"
              errorMessage="Tidak dapat memuat hasil pencarian. Silakan coba lagi."
              minHeight="300px"
            >
              <motion.div
                key={tab}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="grid-poster"
                data-cinema-stagger
              >
                {data[tab].map((movie) => (
                  <MovieCard key={movie.id} movie={movie} kind={tab === "tv" ? "tv" : "movie"} />
                ))}
              </motion.div>
            </ErrorBoundarySection>
          )}

          {}
          {tab === "person" && data.person.length > 0 && (
            <ErrorBoundarySection
              sectionName="search-person"
              errorTitle="Gagal Memuat Pemeran"
              errorMessage="Tidak dapat memuat daftar pemeran. Silakan coba lagi."
              minHeight="300px"
            >
              <motion.div
                key="person"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))",
                  gap: "1.2rem",
                }}
              >
                {data.person.map((person) => (
                  <Link
                    key={person.id}
                    to={`/person/${person.id}`}
                    style={{ textDecoration: "none", color: "inherit" }}
                  >
                    <div style={{ textAlign: "center" }}>
                      <img
                        src={imgUrl(person.profile_path, "w342") || FALLBACK_IMG}
                        alt={person.name}
                        loading="lazy"
                        style={{
                          width: "100%",
                          aspectRatio: "2/3",
                          objectFit: "cover",
                          borderRadius: "10px",
                          background: "rgba(232,184,75,0.15)",
                        }}
                        onError={(e) => { e.currentTarget.src = FALLBACK_IMG; }}
                      />
                      <div style={{ marginTop: "0.5rem", fontSize: "0.85rem", fontWeight: 600, color: "#FAF7F0" }}>
                        {person.name}
                      </div>
                      <div style={{ fontSize: "0.72rem", color: "#8f8b84", marginTop: "0.2rem" }}>
                        {person.known_for.filter(Boolean).join(" • ")}
                      </div>
                    </div>
                  </Link>
                ))}
              </motion.div>
            </ErrorBoundarySection>
          )}

          {}
          {hasMore && <div ref={sentinelRef} style={{ height: "1px" }} />}

          {}
          {(loading || loadingMore) && (
            <div style={{ display: "flex", justifyContent: "center", padding: "2rem 0" }}>
              <div className="loader-3d" style={{ transform: "scale(0.6)" }}>
                <div className="ring ring-1" />
                <div className="ring ring-2" />
                <div className="ring ring-3" />
              </div>
            </div>
          )}

          {query && total === 0 && !loading && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              style={{ textAlign: "center", padding: "4rem 2rem", color: "#8f8b84" }}
            >
              <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ margin: "0 auto 1rem", opacity: 0.4 }}>
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <p style={{ fontSize: "1.1rem" }}>Tidak ditemukan hasil untuk "{query}"</p>
              <p style={{ fontSize: "0.9rem", marginTop: "0.5rem" }}>Coba kata kunci lain</p>
            </motion.div>
          )}

          {!query && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              style={{ textAlign: "center", padding: "4rem 2rem", color: "#8f8b84" }}
            >
              <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ margin: "0 auto 1rem", opacity: 0.4 }}>
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <p style={{ fontSize: "1.1rem" }}>Ketik judul film untuk mencari</p>
              <p style={{ fontSize: "0.9rem", marginTop: "0.5rem" }}>Gunakan search bar di atas</p>
            </motion.div>
          )}
        </motion.div>
      </div>
    </div>
  );
}
