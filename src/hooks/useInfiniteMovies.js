// src/hooks/useInfiniteMovies.js
import { useState, useEffect, useRef, useCallback } from "react";
import { fetchMoviesPage, fetchTvPage } from "../api/tmdb";

export default function useInfiniteMovies({ genreId, category, query, media = "movie", originalLanguage, withoutGenre } = {}) {
  const [movies, setMovies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const pageRef = useRef(1);
  const sentinelRef = useRef(null);
  const busyRef = useRef(false); // race lock: cegah 2 observer callback tumpang tindih
  const fetcher = media === "tv" ? fetchTvPage : fetchMoviesPage;

  const loadFirst = useCallback(async () => {
    setLoading(true);
    pageRef.current = 1;
    try {
      const { movies: first, totalPages } = await fetcher({ genreId, category, page: 1, query, originalLanguage, withoutGenre });
      setMovies(first);
      setHasMore(totalPages > 1);
    } catch (err) {
      console.error(err);
      setMovies([]);
      setHasMore(false);
    } finally {
      setLoading(false);
    }
  }, [fetcher, genreId, category, query, originalLanguage, withoutGenre]);

  useEffect(() => { loadFirst(); }, [loadFirst]);

  const loadMore = useCallback(async () => {
    if (loading || loadingMore || !hasMore || busyRef.current) return;
    busyRef.current = true;
    setLoadingMore(true);
    try {
      const next = pageRef.current + 1;
      const { movies: more, totalPages } = await fetcher({ genreId, category, page: next, query, originalLanguage, withoutGenre });
      setMovies((prev) => {
        const seen = new Set(prev.map((m) => m.id));
        return [...prev, ...more.filter((m) => !seen.has(m.id))];
      });
      pageRef.current = next;
      setHasMore(totalPages > next);
    } catch (err) {
      // Network hiccup ≠ end of list — keep hasMore true so scroll retries.
      console.error(err);
    } finally {
      busyRef.current = false;
      setLoadingMore(false);
    }
  }, [loading, loadingMore, hasMore, fetcher, genreId, category, query, originalLanguage, withoutGenre]);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const obs = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting) loadMore();
    }, { rootMargin: "400px" });
    obs.observe(el);
    return () => obs.disconnect();
  }, [loadMore, loading]);

  return { movies, loading, loadingMore, hasMore, sentinelRef };
}
