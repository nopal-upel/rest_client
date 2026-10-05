
import { useRef, useCallback } from "react";
import { Link } from "react-router-dom";
import MovieCard from "./MovieCard";
import RowSkeleton from "./RowSkeleton";
import { CaretRight, CaretLeft } from "@phosphor-icons/react";
import { useSwipe, useCarouselKeyboard } from "../hooks/useSwipe";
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

export default function MovieRow({ title, movies, to, kind = "movie", skeleton = false, skeletonCount = 6 }) {
  const ref = useRef(null);
  const { prewarm, cancelPrewarm } = useStreamPrewarm();
  const CARD_WIDTH = 164;
  const { handleTouchStart, handleTouchMove, handleTouchEnd } = useSwipe({
    containerRef: ref,
    cardWidth: CARD_WIDTH,
    threshold: 50,
  });
  const { handleKeyDown } = useCarouselKeyboard({
    containerRef: ref,
    cardWidth: CARD_WIDTH,
  });

  const scroll = (dir) => {
    ref.current?.scrollBy({ left: dir * (ref.current.clientWidth * 0.8), behavior: "smooth" });
  };
  if (skeleton) {
    return <RowSkeleton count={skeletonCount} title={title} />;
  }

  if (!movies?.length) return null;

  return (
    <section style={{ marginBottom: "2.5rem", position: "relative" }}>
      <div
        className="row-pad"
        style={{
          display: "flex",
          alignItems: "baseline",
          justifyContent: "space-between",
          paddingLeft: "2rem",
          paddingRight: "2rem",
          marginBottom: "0.9rem",
        }}
      >
        <h2 className="section-header-cinema" data-cinema-heading style={{ margin: 0 }}>{title}</h2>
        {to && (
          <Link
            to={to}
            data-cinema-sub
            style={{
              textDecoration: "none",
              color: "#8f8b84",
              fontSize: "0.85rem",
              fontWeight: 600,
              transition: "color 0.2s ease",
              display: "flex",
              alignItems: "center",
              gap: "6px",
            }}
          >
            <span>Lihat Semua</span>
            <CaretRight weight="bold" size={16} color="#e8b84b" />
          </Link>
        )}
      </div>

      <div style={{ position: "relative" }}>
        {}
        <button
          onClick={() => scroll(-1)}
          aria-label="Scroll left"
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            bottom: 0,
            width: "42px",
            zIndex: 10,
            border: "none",
            background: "linear-gradient(90deg, rgba(10,10,15,0.95), transparent)",
            color: "#e8b84b",
            fontSize: "1.4rem",
            cursor: "pointer",
            display: movies.length > 6 ? "flex" : "none",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <CaretLeft weight="bold" size={24} />
        </button>
        <button
          onClick={() => scroll(1)}
          aria-label="Scroll right"
          style={{
            position: "absolute",
            right: 0,
            top: 0,
            bottom: 0,
            width: "42px",
            zIndex: 10,
            border: "none",
            background: "linear-gradient(-90deg, rgba(10,10,15,0.95), transparent)",
            color: "#e8b84b",
            fontSize: "1.4rem",
            cursor: "pointer",
            display: movies.length > 6 ? "flex" : "none",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <CaretRight weight="bold" size={24} />
        </button>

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
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onKeyDown={handleKeyDown}
          tabIndex={0}
          role="region"
          aria-label={`Carousel: ${title}`}
        >
          {movies.map((m) => (
            <div
              key={m.id}
              style={{
                position: "relative",
                flexShrink: 0,
                width: "clamp(110px, 28vw, 150px)",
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
      </div>
    </section>
  );
}
