
import { useState, useRef, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "motion/react";
import { fetchMultiSearch } from "../api/tmdb";
import { MagnifyingGlass, X, Clock, Trash } from "@phosphor-icons/react";

const RECENT_SEARCHES_KEY = "upel:recent-searches";
const MAX_RECENT = 5;
const DEBOUNCE_MS = 300;

export default function SearchAutocomplete({
  onSearch,
  onClose,
  placeholder = "Cari film, serial, pemeran...",
  initialValue = "",
}) {
  const [query, setQuery] = useState(initialValue);
  const [suggestions, setSuggestions] = useState([]);
  const [recentSearches, setRecentSearches] = useState([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef(null);
  const dropdownRef = useRef(null);
  const debounceRef = useRef(null);
  useEffect(() => {
    try {
      const stored = localStorage.getItem(RECENT_SEARCHES_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        setRecentSearches(parsed.slice(0, MAX_RECENT));
      }
    } catch { }
  }, []);
  const saveRecentSearch = useCallback((search) => {
    if (!search.trim()) return;
    setRecentSearches((prev) => {
      const filtered = prev.filter((s) => s.toLowerCase() !== search.toLowerCase());
      const updated = [search, ...filtered].slice(0, MAX_RECENT);
      try {
        localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(updated));
      } catch { }
      return updated;
    });
  }, []);
  const clearRecentSearches = useCallback(() => {
    setRecentSearches([]);
    try {
      localStorage.removeItem(RECENT_SEARCHES_KEY);
    } catch { }
  }, []);
  const debouncedSearch = useCallback((searchQuery) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);

    if (!searchQuery.trim()) {
      setSuggestions([]);
      return;
    }

    debounceRef.current = setTimeout(async () => {
      setLoading(true);
      try {
        const results = await fetchMultiSearch({ query: searchQuery.trim(), page: 1 });
        const combined = [
          ...(results.movie || []).map((m) => ({ ...m, media_type: "movie" })),
          ...(results.tv || []).map((t) => ({ ...t, media_type: "tv" })),
          ...(results.person || []).map((p) => ({ ...p, media_type: "person" })),
        ];
        setSuggestions(combined.slice(0, 8));
      } catch (err) {
        console.error("Search autocomplete error:", err);
        setSuggestions([]);
      } finally {
        setLoading(false);
      }
    }, DEBOUNCE_MS);
  }, []);
  const handleQueryChange = useCallback((e) => {
    const value = e.target.value;
    setQuery(value);
    setSelectedIndex(-1);
    debouncedSearch(value);
    setShowDropdown(true);
  }, [debouncedSearch]);
  const handleKeyDown = useCallback((e) => {
    const maxIndex = suggestions.length - 1;

    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setSelectedIndex((prev) => (prev < maxIndex ? prev + 1 : 0));
        break;
      case "ArrowUp":
        e.preventDefault();
        setSelectedIndex((prev) => (prev > 0 ? prev - 1 : maxIndex));
        break;
      case "Enter":
        e.preventDefault();
        if (selectedIndex >= 0 && suggestions[selectedIndex]) {
          handleSelect(suggestions[selectedIndex]);
        } else if (query.trim()) {
          handleSearch(query.trim());
        }
        break;
      case "Escape":
        setShowDropdown(false);
        setSelectedIndex(-1);
        onClose?.();
        break;
      case "Tab":
        if (selectedIndex >= 0 && suggestions[selectedIndex]) {
          e.preventDefault();
          handleSelect(suggestions[selectedIndex]);
        }
        break;
      default:
        break;
    }
  }, [suggestions, selectedIndex, query]);
  const handleSelect = useCallback((item) => {
    const searchQuery = item.media_type === "person"
      ? item.name
      : (item.title || item.name);
    setQuery(searchQuery);
    saveRecentSearch(searchQuery);
    handleSearch(searchQuery);
    setShowDropdown(false);
    setSelectedIndex(-1);
  }, [saveRecentSearch]);
  const handleSearch = useCallback((searchQuery) => {
    if (!searchQuery.trim()) return;
    saveRecentSearch(searchQuery);
    onSearch?.(searchQuery);
    setShowDropdown(false);
    setSelectedIndex(-1);
  }, [onSearch, saveRecentSearch]);
  const handleRecentClick = useCallback((search) => {
    setQuery(search);
    saveRecentSearch(search);
    handleSearch(search);
    setShowDropdown(false);
  }, [saveRecentSearch, handleSearch]);
  const handleClear = useCallback(() => {
    setQuery("");
    setSuggestions([]);
    setSelectedIndex(-1);
    inputRef.current?.focus();
  }, []);
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setShowDropdown(false);
        setSelectedIndex(-1);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);
  useEffect(() => {
    inputRef.current?.focus();
  }, []);
  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const hasSuggestions = suggestions.length > 0;
  const hasRecent = recentSearches.length > 0;
  const showContent = showDropdown && (hasSuggestions || hasRecent || query.trim());

  return (
    <div ref={dropdownRef} style={{ position: "relative", width: "100%", maxWidth: "560px" }}>
      {}
      <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
        <div
          style={{
            position: "absolute",
            left: "16px",
            display: "flex",
            alignItems: "center",
            color: "#8f8b84",
            pointerEvents: "none",
            zIndex: 1,
          }}
        >
          <MagnifyingGlass weight="regular" size={20} />
        </div>
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={handleQueryChange}
          onKeyDown={handleKeyDown}
          onFocus={() => setShowDropdown(true)}
          placeholder={placeholder}
          autoComplete="off"
          spellCheck={false}
          style={{
            width: "100%",
            padding: "14px 56px 14px 52px",
            fontSize: "1rem",
            fontFamily: "inherit",
            color: "#FAF7F0",
            background: "rgba(18, 18, 26, 0.9)",
            border: "1px solid rgba(232, 184, 75, 0.3)",
            borderRadius: "9999px",
            outline: "none",
            transition: "all 0.2s ease",
            boxShadow: "0 4px 24px rgba(0, 0, 0, 0.3)",
            backdropFilter: "blur(12px)",
            WebkitBackdropFilter: "blur(12px)",
          }}
          onMouseEnter={(e) => {
            e.target.style.borderColor = "rgba(232, 184, 75, 0.5)";
          }}
          onMouseLeave={(e) => {
            if (document.activeElement !== e.target) {
              e.target.style.borderColor = "rgba(232, 184, 75, 0.3)";
            }
          }}
        />
        {query && (
          <button
            onClick={handleClear}
            aria-label="Hapus pencarian"
            style={{
              position: "absolute",
              right: "8px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: "36px",
              height: "36px",
              borderRadius: "50%",
              background: "rgba(255, 255, 255, 0.08)",
              border: "1px solid rgba(255, 255, 255, 0.15)",
              color: "#8f8b84",
              cursor: "pointer",
              transition: "all 0.2s ease",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = "rgba(248, 113, 113, 0.15)";
              e.currentTarget.style.borderColor = "rgba(248, 113, 113, 0.3)";
              e.currentTarget.style.color = "#f87171";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = "rgba(255, 255, 255, 0.08)";
              e.currentTarget.style.borderColor = "rgba(255, 255, 255, 0.15)";
              e.currentTarget.style.color = "#8f8b84";
            }}
          >
            <X weight="bold" size={18} />
          </button>
        )}
        {loading && (
          <div
            style={{
              position: "absolute",
              right: query ? "60px" : "12px",
              display: "flex",
              alignItems: "center",
              color: "#e8b84b",
            }}
          >
            <div className="loader-3d" style={{ transform: "scale(0.4)" }}>
              <div className="ring ring-1" />
              <div className="ring ring-2" />
              <div className="ring ring-3" />
            </div>
          </div>
        )}
      </div>

      {}
      <AnimatePresence>
        {showContent && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            style={{
              position: "absolute",
              top: "calc(100% + 8px)",
              left: 0,
              right: 0,
              zIndex: 50,
              background: "rgba(10, 12, 20, 0.98)",
              border: "1px solid rgba(232, 184, 75, 0.2)",
              borderRadius: "16px",
              boxShadow: "0 16px 48px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(232, 184, 75, 0.1)",
              backdropFilter: "blur(16px)",
              WebkitBackdropFilter: "blur(16px)",
              overflow: "hidden",
              maxHeight: "520px",
              overflowY: "auto",
            }}
          >
            {}
            {hasSuggestions && (
              <div style={{ padding: "4px" }}>
                {suggestions.map((item, index) => {
                  const isSelected = index === selectedIndex;
                  const image = item.poster_path || item.profile_path;
                  const title = item.title || item.name;
                  const subtitle = item.media_type === "movie"
                    ? "Film"
                    : item.media_type === "tv"
                      ? "Serial TV"
                      : "Pemeran";
                  const year = item.release_date?.slice(0, 4)
                    || item.first_air_date?.slice(0, 4)
                    || "";

                  return (
                    <motion.button
                      key={`${item.media_type}-${item.id}`}
                      onClick={() => handleSelect(item)}
                      onMouseEnter={() => setSelectedIndex(index)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "12px",
                        width: "100%",
                        padding: "10px 12px",
                        borderRadius: "10px",
                        border: "none",
                        background: isSelected
                          ? "rgba(232, 184, 75, 0.12)"
                          : "transparent",
                        color: "#FAF7F0",
                        textAlign: "left",
                        cursor: "pointer",
                        transition: "background 0.15s ease",
                      }}
                      whileHover={{ scale: 1.01 }}
                      whileTap={{ scale: 0.99 }}
                    >
                      {image && (
                        <img
                          src={`https:
                          alt=""
                          loading="lazy"
                          style={{
                            width: "48px",
                            height: "72px",
                            objectFit: "cover",
                            borderRadius: "6px",
                            background: "rgba(232, 184, 75, 0.15)",
                            flexShrink: 0,
                          }}
                        />
                      )}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "8px",
                          marginBottom: "2px",
                        }}>
                          <span style={{
                            fontSize: "0.9rem",
                            fontWeight: 600,
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}>
                            {title}
                          </span>
                          {year && (
                            <span style={{
                              fontSize: "0.7rem",
                              color: "#8f8b84",
                              fontWeight: 500,
                            }}>
                              {year}
                            </span>
                          )}
                        </div>
                        <span style={{
                          fontSize: "0.7rem",
                          color: "#e8b84b",
                          fontWeight: 600,
                          textTransform: "uppercase",
                          letterSpacing: "0.04em",
                        }}>
                          {subtitle}
                        </span>
                      </div>
                    </motion.button>
                  );
                })}
              </div>
            )}

            {}
            {hasRecent && (!hasSuggestions || query.trim()) && (
              <div style={{
                borderTop: "1px solid rgba(255, 255, 255, 0.08)",
                padding: "8px 4px",
              }}>
                <div style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "0 12px 8px",
                }}>
                  <span style={{
                    fontSize: "0.7rem",
                    fontWeight: 700,
                    color: "#8f8b84",
                    textTransform: "uppercase",
                    letterSpacing: "0.08em",
                  }}>
                    Pencarian Terbaru
                  </span>
                  <button
                    onClick={clearRecentSearches}
                    aria-label="Hapus riwayat pencarian"
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "4px",
                      padding: "4px 8px",
                      borderRadius: "6px",
                      border: "none",
                      background: "transparent",
                      color: "#6b7280",
                      fontSize: "0.65rem",
                      fontWeight: 600,
                      cursor: "pointer",
                      transition: "all 0.2s ease",
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.color = "#f87171";
                      e.currentTarget.style.background = "rgba(248, 113, 113, 0.1)";
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.color = "#6b7280";
                      e.currentTarget.style.background = "transparent";
                    }}
                  >
                    <Trash weight="bold" size={12} />
                    Hapus
                  </button>
                </div>
                {recentSearches.map((search) => (
                  <motion.button
                    key={search}
                    onClick={() => handleRecentClick(search)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "12px",
                      width: "100%",
                      padding: "10px 12px",
                      borderRadius: "10px",
                      border: "none",
                      background: "transparent",
                      color: "#FAF7F0",
                      textAlign: "left",
                      cursor: "pointer",
                      transition: "background 0.15s ease",
                    }}
                    whileHover={{ background: "rgba(255, 255, 255, 0.04)" }}
                    whileTap={{ scale: 0.99 }}
                  >
                    <div style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      width: "28px",
                      height: "28px",
                      borderRadius: "50%",
                      background: "rgba(232, 184, 75, 0.15)",
                      color: "#e8b84b",
                      flexShrink: 0,
                    }}>
                      <Clock weight="bold" size={14} />
                    </div>
                    <span style={{
                      fontSize: "0.9rem",
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}>
                      {search}
                    </span>
                  </motion.button>
                ))}
              </div>
            )}

            {}
            {query.trim() && !hasSuggestions && !hasRecent && !loading && (
              <div style={{
                padding: "2rem",
                textAlign: "center",
                color: "#8f8b84",
              }}>
                <MagnifyingGlass
                  weight="regular"
                  size={32}
                  style={{ margin: "0 auto 0.75rem", opacity: 0.3 }}
                />
                <p style={{ margin: 0, fontSize: "0.9rem" }}>
                  Tidak ada saran untuk "{query}"
                </p>
                <p style={{ margin: "0.5rem 0 0", fontSize: "0.8rem" }}>
                  Coba kata kunci lain
                </p>
              </div>
            )}

            {}
            {!query.trim() && !hasRecent && !loading && (
              <div style={{
                padding: "2rem",
                textAlign: "center",
                color: "#8f8b84",
              }}>
                <MagnifyingGlass
                  weight="regular"
                  size={32}
                  style={{ margin: "0 auto 0.75rem", opacity: 0.3 }}
                />
                <p style={{ margin: 0, fontSize: "0.9rem" }}>
                  Mulai ketik untuk mencari
                </p>
                <p style={{ margin: "0.5rem 0 0", fontSize: "0.8rem" }}>
                  Film, serial TV, atau pemeran
                </p>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}