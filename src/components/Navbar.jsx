import { NavLink, Link, useNavigate } from "react-router-dom";
import { useEffect, useState, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { fetchGenres, fetchMultiSearch, fallbackImg } from "../api/tmdb";

function navLinks() {
  return [
    { label: "Beranda", to: "/" },
    { label: "Akan Datang", to: "/status/Upcoming" },
    { label: "Daftar Saya", to: "/mylist" },
  ];
}

// Dropdown kategori — Netflix style: semua konten reachable dari navbar
const CATEGORY_MENUS = [
  {
    label: "Film",
    items: [
      { label: "Sedang Tren", to: "/category/trending" },
      { label: "Terbaik", to: "/category/top-rated" },
      { label: "Akan Datang", to: "/category/upcoming" },
      { label: "Aksi", to: "/category/action" },
      { label: "Komedi", to: "/category/comedy" },
      { label: "Horor", to: "/category/horror" },
      { label: "Fiksi Ilmiah", to: "/category/sci-fi" },
      { label: "Romantis", to: "/category/romance" },
      { label: "Thriller", to: "/category/thriller" },
    ],
  },
  {
    label: "Series",
    items: [
      { label: "Semua Series", to: "/series/series" },
      { label: "Terbaru", to: "/category/series-latest" },
      { label: "Terbaik", to: "/category/series-top-rated" },
      { label: "Trending", to: "/category/series-trending" },
      { label: "Akan Datang", to: "/category/series-upcoming" },
    ],
  },
  {
    label: "Anime",
    items: [
      { label: "Semua Anime", to: "/series/anime" },
    ],
  },
  {
    label: "Drakor",
    items: [
      { label: "Semua Drakor", to: "/series/drakor" },
    ],
  },
  {
    label: "TV",
    items: [
      { label: "Variety Show", to: "/category/tv-variety" },
      { label: "Dokumenter", to: "/category/tv-documentary" },
    ],
  },
];

export default function Navbar() {
  const links = navLinks();
  const [scrolled, setScrolled] = useState(false);
  const [genres, setGenres] = useState([]);
  const [openMenu, setOpenMenu] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchSuggestions, setSearchSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const searchInputRef = useRef(null);
  const suggestionsRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Kategori genres — data existing dari TMDB, dipakai di Navbar (referensi: sidebar/category nav)
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const g = await fetchGenres();
        if (alive) setGenres((g || []).slice(0, 12));
      } catch (err) {
        console.error("Navbar genres:", err);
      }
    })();
    return () => { alive = false; };
  }, []);

  // Global search suggestions (Netflix style: mix movie+tv, min 2 chars, debounce 300ms)
  useEffect(() => {
    if (searchQuery.trim().length < 2) {
      setSearchSuggestions([]);
      setShowSuggestions(false);
      return;
    }
    let alive = true;
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setSearchLoading(true);
      try {
        const g = await fetchMultiSearch({ query: searchQuery.trim(), page: 1 }, ctrl.signal);
        if (alive) {
          const q = searchQuery.trim().toLowerCase();
          const rank = (arr) =>
            (arr || [])
              .map((m) => {
                const t = (m.title || m.name || "").toLowerCase();
                if (t.startsWith(q)) return { m, s: 3 };
                if (t.includes(q)) return { m, s: 2 };
                return null;
              })
              .filter(Boolean);
          // Mix movie + tv, urut relevansi, ambil 8 paling relevan
          const mixed = [...rank(g.movie).map((x) => ({ ...x, kind: "movie" })), ...rank(g.tv).map((x) => ({ ...x, kind: "tv" }))]
            .sort((a, b) => b.s - a.s)
            .slice(0, 8)
            .map((x) => x.m);
          setSearchSuggestions(mixed);
          setShowSuggestions(true);
        }
      } catch (err) {
        console.error("Search suggestions:", err);
        if (alive) setSearchSuggestions([]);
      } finally {
        if (alive) setSearchLoading(false);
      }
    }, 300); // Debounce 300ms
    return () => { alive = false; clearTimeout(timer); ctrl.abort(); };
  }, [searchQuery]);

  // Click outside to close suggestions
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (searchInputRef.current && !searchInputRef.current.contains(e.target) &&
          suggestionsRef.current && !suggestionsRef.current.contains(e.target)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/search?q=${encodeURIComponent(searchQuery.trim())}`);
      setShowSuggestions(false);
    }
  };

  const handleSuggestionClick = (item) => {
    // TV → halaman detail TV
    if (item.kind === "tv") {
      navigate(`/tv/${item.id}`);
    } else {
      navigate(`/movie/${item.id}`);
    }
    setSearchQuery("");
    setShowSuggestions(false);
    if (searchInputRef.current) searchInputRef.current.blur();
  };

  const img = (p) => (p ? `https://image.tmdb.org/t/p/w92${p}` : fallbackImg(92, 138));

  return (
    <motion.header
      initial={{ y: -80 }}
      animate={{ y: 0 }}
      transition={{ duration: 0.6, ease: [0.25, 0.46, 0.45, 0.94] }}
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        zIndex: "var(--z-nav)",
        transition: "background 0.3s ease, backdrop-filter 0.3s ease, box-shadow 0.3s ease",
      }}
      className={scrolled ? "glass-nav glass-nav-scrolled" : "glass-nav"}
    >
      <div
        style={{
          maxWidth: "1400px",
          margin: "0 auto",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "0 2rem",
          paddingTop: "env(safe-area-inset-top, 0px)",
          height: scrolled ? "calc(60px + env(safe-area-inset-top, 0px))" : "calc(72px + env(safe-area-inset-top, 0px))",
          transition: "height 0.3s ease",
        }}
      >
        {/* Logo */}
        <div style={{ display: "flex", alignItems: "center", gap: "1.4rem" }}>
          <Link
            to="/"
            style={{ display: "flex", alignItems: "center", gap: "0.6rem", textDecoration: "none", flexShrink: 0 }}
          >
            <span
              style={{
                fontSize: "1.35rem",
                fontWeight: 700,
                color: "#FAF7F0",
                letterSpacing: "-0.02em",
                fontFamily: "'Playfair Display', Georgia, serif",
              }}
            >
              Plix
            </span>          </Link>

          {/* Links */}
          <nav className="nav-desktop" style={{ display: "flex", gap: "1.3rem", alignItems: "center" }}>
            {links.map((l) => (
              <NavLink
                key={l.to + l.label}
                to={l.to}
                end={l.to === "/"}
                style={{ textDecoration: "none", position: "relative" }}
              >
                {({ isActive }) => (
                  <span
                    style={{
                      fontSize: "0.86rem",
                      fontWeight: isActive ? 700 : 500,
                      color: isActive ? "#FAF7F0" : "#8f8b84",
                      transition: "color 0.2s ease",
                      cursor: "pointer",
                    }}
                  >
                    {l.label}
                    {isActive && (
                      <span
                        style={{
                          position: "absolute",
                          bottom: -6,
                          left: 0,
                          right: 0,
                          height: 2,
                          borderRadius: 2,
                          background: "#e8b84b",
                          boxShadow: "0 0 12px rgba(232,184,75,0.6)",
                        }}
                      />
                    )}
                  </span>
                )}
              </NavLink>
            ))}

            {/* Dropdown kategori — Film/Series/Anime/Drakor/TV */}
            {CATEGORY_MENUS.map((menu) => (
              <div
                key={menu.label}
                style={{ position: "relative" }}
                onMouseEnter={() => setOpenMenu(menu.label)}
                onMouseLeave={() => setOpenMenu(null)}
              >
                <button
                  aria-label={menu.label}
                  onClick={() => setOpenMenu(openMenu === menu.label ? null : menu.label)}
                  style={{
                    background: "none",
                    border: "none",
                    color: "#8f8b84",
                    fontSize: "0.86rem",
                    fontWeight: 500,
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: 5,
                    padding: 0,
                    fontFamily: "inherit",
                  }}
                >
                  {menu.label} <span style={{ fontSize: "0.6rem", color: "#e8b84b" }}>▾</span>
                </button>
                <AnimatePresence>
                  {openMenu === menu.label && (
                    <motion.div
                      initial={{ opacity: 0, y: 8, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 8, scale: 0.97 }}
                      transition={{ duration: 0.18 }}
                      style={{
                        position: "absolute",
                        top: "calc(100% + 12px)",
                        left: 0,
                        minWidth: "220px",
                        background: "linear-gradient(160deg, rgba(14,14,21,0.97) 0%, rgba(10,10,15,0.97) 100%)",
                        backdropFilter: "blur(20px)",
                        border: "1px solid rgba(232,184,75,0.18)",
                        borderRadius: "14px",
                        padding: "8px",
                        boxShadow: "0 24px 60px rgba(0,0,0,0.6)",
                      }}
                    >
                      {menu.items.map((item) => (
                        <Link
                          key={item.to}
                          to={item.to}
                          onClick={() => setOpenMenu(null)}
                          style={{
                            display: "block",
                            padding: "7px 12px",
                            borderRadius: "8px",
                            color: "#c9c5bc",
                            fontSize: "0.82rem",
                            textDecoration: "none",
                            transition: "background 0.15s ease, color 0.15s ease",
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.background = "rgba(232,184,75,0.14)";
                            e.currentTarget.style.color = "#f2d38a";
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.background = "transparent";
                            e.currentTarget.style.color = "#c9c5bc";
                          }}
                        >
                          {item.label}
                        </Link>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ))}

            {/* Genres dropdown — referensi: kategori/browse */}
            {genres.length > 0 && (
              <div
                style={{ position: "relative" }}
                onMouseEnter={() => setOpenMenu("Genre")}
                onMouseLeave={() => setOpenMenu(null)}
              >
                  <button
                  aria-label="Genres"
                  onClick={() => setOpenMenu(openMenu === "Genre" ? null : "Genre")}
                  style={{
                    background: "none",
                    border: "none",
                    color: "#8f8b84",
                    fontSize: "0.86rem",
                    fontWeight: 500,
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: 5,
                    padding: 0,
                    fontFamily: "inherit",
                  }}
                >
                  Genre <span style={{ fontSize: "0.6rem", color: "#e8b84b" }}>▾</span>
                </button>
                <AnimatePresence>
                  {openMenu === "Genre" && (
                    <motion.div
                      initial={{ opacity: 0, y: 8, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 8, scale: 0.97 }}
                      transition={{ duration: 0.18 }}
                      style={{
                        position: "absolute",
                        top: "calc(100% + 12px)",
                        left: 0,
                        minWidth: "220px",
                        background: "linear-gradient(160deg, rgba(14,14,21,0.97) 0%, rgba(10,10,15,0.97) 100%)",
                        backdropFilter: "blur(20px)",
                        border: "1px solid rgba(232,184,75,0.18)",
                        borderRadius: "14px",
                        padding: "8px",
                        boxShadow: "0 24px 60px rgba(0,0,0,0.6)",
                      }}
                    >
                      {genres.map((g) => (
                        <Link
                          key={g.id}
                          to={`/genre/${g.id}/${g.name}`}
                          onClick={() => setOpenMenu(null)}
                          style={{
                            display: "block",
                            padding: "7px 12px",
                            borderRadius: "8px",
                            color: "#c9c5bc",
                            fontSize: "0.82rem",
                            textDecoration: "none",
                            transition: "background 0.15s ease, color 0.15s ease",
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.background = "rgba(232,184,75,0.14)";
                            e.currentTarget.style.color = "#f2d38a";
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.background = "transparent";
                            e.currentTarget.style.color = "#c9c5bc";
                          }}
                        >
                          {g.name}
                        </Link>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}
          </nav>
        </div>

        {/* Right: search + avatar */}
        <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
          <div className="nav-search" style={{ position: "relative" }} ref={searchInputRef}>
            <form onSubmit={handleSearchSubmit} style={{ position: "relative" }}>
              <input
                ref={(el) => { searchInputRef.current = el; }}
                type="text"
                placeholder="Cari film..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onFocus={() => searchQuery.length >= 2 && searchSuggestions.length > 0 && setShowSuggestions(true)}
                style={{
                  padding: "8px 36px 8px 14px",
                  fontSize: "0.85rem",
                  borderRadius: "999px",
                  border: "1px solid rgba(232,184,75,0.2)",
                  background: "transparent",
                  color: "#FAF7F0",
                  outline: "none",
                  width: "200px",
                  transition: "border 0.2s ease, box-shadow 0.2s ease, width 0.2s ease",
                }}
                onFocusCapture={(e) => { e.target.style.borderColor = "#e8b84b"; e.target.style.width = "260px"; }}
                onBlur={(e) => { e.target.style.borderColor = "rgba(232,184,75,0.2)"; e.target.style.width = "200px"; }}
              />
              {searchLoading && (
                <div style={{
                  position: "absolute",
                  right: "12px",
                  top: "50%",
                  transform: "translateY(-50%)",
                  width: "16px",
                  height: "16px",
                  border: "2px solid #e8b84b",
                  borderTopColor: "transparent",
                  borderRadius: "50%",
                  animation: "spin 0.8s linear infinite",
                }} />
              )}
            </form>

            {/* Suggestions dropdown - quick suggestions (Netflix style) */}
            <AnimatePresence>
              {showSuggestions && searchSuggestions.length > 0 && (
                <motion.div
                  ref={suggestionsRef}
                  initial={{ opacity: 0, y: -8, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.98 }}
                  transition={{ duration: 0.15 }}
                  style={{
                    position: "absolute",
                    top: "calc(100% + 8px)",
                    left: 0,
                    right: 0,
                    background: "linear-gradient(160deg, rgba(14,14,21,0.98) 0%, rgba(10,10,15,0.98) 100%)",
                    backdropFilter: "blur(20px)",
                    border: "1px solid rgba(232,184,75,0.18)",
                    borderRadius: "12px",
                    boxShadow: "0 24px 60px rgba(0,0,0,0.6)",
                    overflowY: "auto",
                    maxHeight: "min(60dvh, 420px)",
                    zIndex: 1000,
                  }}
                >
                  {searchSuggestions.map((item) => (
                    <button
                      key={`${item.kind}-${item.id}`}
                      onClick={() => handleSuggestionClick(item)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "12px",
                        width: "100%",
                        padding: "8px 14px",
                        border: "none",
                        background: "transparent",
                        color: "#FAF7F0",
                        textAlign: "left",
                        cursor: "pointer",
                        transition: "background 0.15s ease",
                      }}
                      onMouseEnter={(e) => e.currentTarget.style.background = "rgba(232,184,75,0.12)"}
                      onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}
                    >
                      <img
                        src={img(item.poster_path)}
                        alt=""
                        style={{
                          width: "34px",
                          height: "48px",
                          objectFit: "cover",
                          borderRadius: "6px",
                          flexShrink: 0,
                          background: "rgba(232,184,75,0.12)",
                        }}
                        onError={(e) => { e.currentTarget.src = fallbackImg(92, 138); }}
                      />
                      <div style={{ minWidth: 0 }}>
                        <div style={{
                          fontSize: "0.85rem",
                          fontWeight: 500,
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}>
                          {item.title}
                        </div>
                        <div style={{ fontSize: "0.72rem", color: "#8f8b84" }}>
                          {item.year} {item.kind === "tv" && "• TV"}
                        </div>
                      </div>
                    </button>
                  ))}
                  <div style={{ padding: "10px 14px", borderTop: "1px solid rgba(232,184,75,0.12)" }}>
                    <button
                      onClick={() => handleSearchSubmit({ preventDefault: () => {} })}
                      style={{
                        width: "100%",
                        padding: "10px",
                        borderRadius: "10px",
                        border: "1px solid rgba(232,184,75,0.5)",
                        background: "rgba(232,184,75,0.14)",
                        color: "#f2d38a",
                        fontSize: "0.85rem",
                        fontWeight: 700,
                        cursor: "pointer",
                        transition: "background 0.15s ease",
                      }}
                      onMouseEnter={(e) => e.currentTarget.style.background = "rgba(232,184,75,0.28)"}
                      onMouseLeave={(e) => e.currentTarget.style.background = "rgba(232,184,75,0.14)"}
                    >
                      Lihat Semua Hasil untuk "{searchQuery}"
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <div
            style={{
              width: "32px",
              height: "32px",
              borderRadius: "50%",
              background: "transparent",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#e8b84b",
              fontWeight: 800,
              fontSize: "0.85rem",
            }}
          >
            P
          </div>

          {/* Hamburger — mobile only */}
          <button
            aria-label="Menu"
            onClick={() => setMenuOpen((v) => !v)}
            className="nav-burger"
            style={{
              display: "none",
              background: "none",
              border: "none",
              color: "#FAF7F0",
              fontSize: "1.4rem",
              cursor: "pointer",
              lineHeight: 1,
              padding: "4px",
            }}
          >
            ☰
          </button>
        </div>
      </div>

      {/* Mobile overlay menu */}
      <AnimatePresence>
        {menuOpen && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.2 }}
            className="nav-mobile-overlay"
            style={{
              position: "absolute",
              top: "100%",
              left: 0,
              right: 0,
              maxHeight: "calc(100dvh - 90px)",
              overflowY: "auto",
              WebkitOverflowScrolling: "touch",
              overscrollBehavior: "contain",
              background: "linear-gradient(160deg, rgba(14,14,21,0.99) 0%, rgba(10,10,15,0.99) 100%)",
              borderBottom: "1px solid rgba(232,184,75,0.15)",
              padding: "1rem 1.5rem 1.5rem",
              zIndex: "var(--z-nav)",
            }}
          >
            <form
              onSubmit={(e) => { handleSearchSubmit(e); setMenuOpen(false); }}
              style={{ marginBottom: "0.75rem" }}
            >
              <input
                type="text"
                placeholder="Cari film atau series..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  width: "100%",
                  padding: "10px 14px",
                  borderRadius: "999px",
                  border: "1px solid rgba(232,184,75,0.2)",
                  background: "rgba(232,184,75,0.08)",
                  color: "#FAF7F0",
                  fontSize: "0.9rem",
                  outline: "none",
                  boxSizing: "border-box",
                }}
              />
            </form>
            {links.map((l) => (
              <NavLink
                key={l.to + l.label}
                to={l.to}
                end={l.to === "/"}
                onClick={() => setMenuOpen(false)}
                style={{ display: "block", padding: "0.7rem 0", color: "#c9c5bc", textDecoration: "none", fontSize: "1rem", fontWeight: 600 }}
              >
                {l.label}
              </NavLink>
            ))}
            {CATEGORY_MENUS.map((menu) => (
              <div key={menu.label} style={{ borderTop: "1px solid rgba(232,184,75,0.1)", marginTop: "0.5rem", paddingTop: "0.5rem" }}>
                <div style={{ color: "#FAF7F0", fontSize: "0.9rem", fontWeight: 700, padding: "0.3rem 0" }}>{menu.label}</div>
                {menu.items.map((item) => (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setMenuOpen(false)}
                    style={{ display: "block", padding: "0.45rem 0", color: "#8f8b84", textDecoration: "none", fontSize: "0.9rem" }}
                  >
                    {item.label}
                  </Link>
                ))}
              </div>
            ))}
            {genres.length > 0 && (
              <div style={{ borderTop: "1px solid rgba(232,184,75,0.1)", marginTop: "0.5rem", paddingTop: "0.5rem" }}>
                {genres.map((g) => (
                  <Link
                    key={g.id}
                    to={`/genre/${g.id}/${g.name}`}
                    onClick={() => setMenuOpen(false)}
                    style={{ display: "block", padding: "0.55rem 0", color: "#8f8b84", textDecoration: "none", fontSize: "0.9rem" }}
                  >
                    {g.name}
                  </Link>
                ))}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.header>
  );
}