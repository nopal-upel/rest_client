import { memo, useCallback, useRef } from "react";
import { Link } from "react-router-dom";
import MovieCard from "./MovieCard";
import { CaretLeft, CaretRight } from "@phosphor-icons/react";

const GRID_SIZES = {
  xs: 110,
  sm: 130,
  md: 150,
  lg: 180,
};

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

export default memo(function MovieGrid({
  title,
  movies,
  to,
  kind = "movie",
  skeleton = false,
  skeletonCount = 6,
  loadMore = false,
  onLoadMore,
  hasMore = false,
  loadingMore = false,
  gridSize = "md",
}) {
  const ref = useRef(null);
  const { prewarm, cancelPrewarm } = useStreamPrewarm();

  if (skeleton) {
    return (
      <section style={{ marginBottom: "2.5rem", position: "relative" }}>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", paddingLeft: "2rem", paddingRight: "2rem", marginBottom: "0.9rem" }}>
          <h2 className="section-header-cinema" style={{ margin: 0 }}>{title}</h2>
        </div>
        <div
          ref={ref}
          className="row-pad"
          data-cinema-stagger
          style={{
            display: "flex",
            gap: "14px",
            overflowX: "auto",
            padding: "1rem 2rem 2rem",
            scrollbarWidth: "none",
            scrollSnapType: "x mandatory",
            WebkitOverflowScrolling: "touch",
            touchAction: "pan-y",
          }}
        >
          {Array.from({ length: skeletonCount }).map((_, i) => (
            <div key={i} style={{ position: "relative", flexShrink: 0, width: GRID_SIZES[gridSize] }}>
              <MovieCard skeleton />
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (!movies?.length) return null;

  const cardWidth = GRID_SIZES[gridSize] || 150;

  const scroll = useCallback((dir) => {
    if (!ref.current) return;
    ref.current.scrollBy({
      left: dir * (ref.current.clientWidth * 0.8),
      behavior: "smooth",
    });
  }, []);

  return (
    <section style={{ marginBottom: "2.5rem", position: "relative" }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", paddingLeft: "2rem", paddingRight: "2rem", marginBottom: "0.9rem" }}>
        <h2 className="section-header-cinema" data-cinema-heading style={{ margin: 0 }}>{title}</h2>
        {loadMore && hasMore && (
          <Link
            to={to}
            style={{
              padding: "0.45rem 1.1rem",
              border: "1px solid #e8b84b",
              background: "rgba(232,184,75,0.25)",
              color: "#FAF7F0",
              fontSize: "0.85rem",
              fontWeight: 600,
              textDecoration: "none",
              borderRadius: "999px",
              transition: "all 0.2s ease",
            }}
          >
            <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <CaretRight weight="bold" size={16} color="#e8b84b" />
              Lihat Semua
            </span>
          </Link>
        )}
      </div>

      <div style={{ position: "relative" }}>
        {!loadMore && movies.length > 6 && (
          <button
            onClick={() => scroll(-1)}
            aria-label="Scroll left"
            style={{
              position: "absolute",
              left: 0,
              top: "50%",
              transform: "translateY(-50%)",
              zIndex: 10,
              background: "linear-gradient(90deg, rgba(10,10,15,0.95), transparent)",
              border: "none",
              color: "#fff",
              fontSize: "1.4rem",
              cursor: "pointer",
              display: movies.length > 6 ? "flex" : "none",
              alignItems: "center",
              justifyContent: "center",
              width: "40px",
              height: "60px",
            }}
          >
            <CaretLeft weight="bold" size={24} />
          </button>
        )}

        <div
          ref={ref}
          className="row-pad"
          data-cinema-stagger
          style={{
            display: "flex",
            gap: "14px",
            overflowX: "auto",
            padding: "1rem 2rem 2rem",
            scrollbarWidth: "none",
            scrollSnapType: "x mandatory",
            WebkitOverflowScrolling: "touch",
            touchAction: "pan-y",
          }}
        >
          {movies.map((m) => (
            <div
              key={m.id}
              style={{
                position: "relative",
                flexShrink: 0,
                width: `${cardWidth}px`,
                scrollSnapAlign: "start",
              }}
            >
              <MovieCard
                movie={m}
                kind={kind}
                onPrewarm={prewarm}
                onCancelPrewarm={cancelPrewarm}
              />
            </div>
          ))}
        </div>

        {!loadMore && movies.length > 6 && (
          <button
            onClick={() => scroll(1)}
            aria-label="Scroll right"
style={{
              position: "absolute",
              right: 0,
              top: "50%",
              transform: "translateY(-50%)",
              zIndex: 10,
              background: "linear-gradient(-90deg, rgba(10,10,15,0.95), transparent)",
              border: "none",
              color: "#fff",
              fontSize: "1.4rem",
              cursor: "pointer",
              display: movies.length > 6 ? "flex" : "none",
              alignItems: "center",
              justifyContent: "center",
              width: "40px",
              height: "60px",
            }}
          >
            <CaretRight weight="bold" size={24} />
          </button>
        )}
      </div>

      {loadMore && hasMore && (
        <div style={{ display: "flex", justifyContent: "center", marginTop: "1rem" }}>
          <button
            onClick={onLoadMore}
            disabled={loadingMore}
            style={{
              padding: "10px 24px",
              borderRadius: "10px",
              background: loadingMore ? "rgba(232,184,75,0.25)" : "#e8b84b",
              color: "#0a0a0f",
              border: "none",
              fontSize: "0.9rem",
              fontWeight: 600,
              cursor: loadingMore ? "default" : "pointer",
              opacity: loadingMore ? 0.6 : 1,
            }}
          >
            {loadingMore ? "Memuat..." : "Load More"}
          </button>
        </div>
      )}
    </section>
  );
});