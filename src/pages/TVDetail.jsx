
import { useState, useEffect, useRef, useCallback } from "react";
import { useParams, Link } from "react-router-dom";
import { motion, useScroll, useTransform } from "motion/react";
import { fetchTvDetail, fetchPersonMovies, getTrailerEmbed, imgUrl, backdropUrl, fallbackImg } from "../api/tmdb";
import ScrollReveal from "../components/ScrollReveal";
import SectionTitle from "../components/SectionTitle";
import Button3D from "../components/Button3D";
import MovieCard from "../components/MovieCard";
import TrailerCover from "../components/TrailerCover";
import PlayerModal from "../components/PlayerModal";
import useMyList from "../hooks/useMyList";
import { Star, Clock, Calendar, Tag, Ticket, Play, X, Check, Plus } from "@phosphor-icons/react";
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

function InfoBadge({ label, value, index }) {
  const icons = {
    Skor: Star,
    "Skor MyDramaList": Star,
    Durasi: Clock,
    Status: Tag,
    Tahun: Calendar,
    Rilis: Calendar,
    Tipe: Ticket,
    Musim: Calendar,
    Episode: Clock,
  };
  const Icon = icons[label] || Tag;
  
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.35, delay: index * 0.05 }}
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "4px",
        padding: "14px 18px",
        background: "transparent",
        borderRadius: "12px",
        border: "none",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
        <Icon weight="bold" size={14} color="#e8b84b" />
        <span style={{ fontSize: "0.68rem", fontWeight: 600, color: "#8f8b84", textTransform: "uppercase", letterSpacing: "0.06em" }}>
        {label}
      </span>
      <span style={{ fontSize: "0.95rem", fontWeight: 700, color: "#FAF7F0" }}>{value}</span>
      </div>
    </motion.div>
  );
}

function DetailHero({ data, cover, trailer, season, setSeason, episode, setEpisode, onPlay, isInList, toggleMyList, onPrewarm, onCancelPrewarm }) {
  const heroRef = useRef(null);
  const { scrollYProgress } = useScroll({ target: heroRef, offset: ["start start", "end start"] });
  const heroOpacity = useTransform(scrollYProgress, [0, 0.8], [1, 0]);

  return (
    <div ref={heroRef} style={{ position: "relative", height: "75dvh", minHeight: "min(420px, 100dvh)", overflow: "hidden" }}>
      {trailer ? (
        <TrailerCover src={trailer} title={data.title} opacity={0.55} />
      ) : (
        <motion.img
          src={cover}
          alt={data.title}
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "115%",
            objectFit: "cover",
            top: "-7.5%",
            filter: "brightness(0.55)",
          }}
        />
      )}
      <div className="hero-vignette-cinema" style={{ position: "absolute", inset: 0, zIndex: 2 }} />

      <motion.div
        className="detail-hero-inner"
        style={{ position: "absolute", bottom: 0, left: 0, right: 0, padding: "2.5rem 3rem 2.5rem", zIndex: 20, opacity: heroOpacity }}
      >
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.15 }}
          style={{ maxWidth: "760px" }}
        >
          <h1
            className="typography-display"
            style={{
              color: "#FAF7F0",
              lineHeight: 1.1,
              marginBottom: "8px",
              textShadow: "0 4px 30px rgba(0,0,0,0.9)",
            }}
          >
            {data.title}
          </h1>
          {data.tagline && (
            <p style={{ color: "#A7A99E", fontSize: "1.05rem", marginBottom: "14px", fontStyle: "italic" }}>
              {data.tagline}
            </p>
          )}

          <div style={{ display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap" }}>
            {data.seasons?.length > 0 && (
              <>
                <select
                  value={season}
                  onChange={(e) => { setSeason(+e.target.value); setEpisode(1); }}
                  style={{
                    background: "rgba(10,10,15,0.7)",
                    color: "#FAF7F0",
                    border: "1px solid rgba(255,255,255,0.35)",
                    borderRadius: "999px",
                    padding: "10px 16px",
                    fontSize: "0.85rem",
                    fontWeight: 700,
                    cursor: "pointer",
                    outline: "none",
                  }}
                >
                  {data.seasons.filter((s) => s.season_number > 0).map((s) => (
                    <option key={s.season_number} value={s.season_number}>Musim {s.season_number}</option>
                  ))}
                </select>
                <select
                  value={episode}
                  onChange={(e) => setEpisode(+e.target.value)}
                  style={{
                    background: "rgba(10,10,15,0.7)",
                    color: "#FAF7F0",
                    border: "1px solid rgba(255,255,255,0.35)",
                    borderRadius: "999px",
                    padding: "10px 16px",
                    fontSize: "0.85rem",
                    fontWeight: 700,
                    cursor: "pointer",
                    outline: "none",
                  }}
                >
                  {Array.from(
                    { length: data.seasons.find((s) => s.season_number === season)?.episode_count || 1 },
                    (_, i) => i + 1
                  ).map((n) => (
                    <option key={n} value={n}>Episode {n}</option>
                  ))}
                </select>
              </>
            )}
            <Button3D
              variant="ghost"
              size="md"
              onClick={onPlay}
              onMouseEnter={() => onPrewarm(data.id, data.imdb_id, data.title, data.year, "tv")}
              onMouseLeave={onCancelPrewarm}
              style={{ borderRadius: "999px", background: "transparent", border: "1px solid rgba(255,255,255,0.35)", color: "#FAF7F0", display: "flex", alignItems: "center", gap: "8px" }}
            >
              <Play weight="bold" size={16} color="#f2d38a" />
              <span>Tonton Sekarang</span>
            </Button3D>
            <Button3D
              variant={isInList ? "success" : "ghost"}
              size="md"
              onClick={toggleMyList}
              style={{ borderRadius: "999px", background: "transparent", display: "flex", alignItems: "center", gap: "8px" }}
            >
              {isInList ? (
                <span style={{display:"flex",alignItems:"center",gap:"6px"}}><Check weight="bold" size={16} color="#7fd6a4" /> Di Daftar Saya</span>
              ) : (
                <span style={{display:"flex",alignItems:"center",gap:"6px"}}><Plus weight="bold" size={16} color="#e8b84b" /> Daftar Saya</span>
              )}
            </Button3D>
          </div>
        </motion.div>
      </motion.div>
    </div>
  );
}

export default function TVDetail() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [playerOpen, setPlayerOpen] = useState(false);
  const [season, setSeason] = useState(1);
  const [episode, setEpisode] = useState(1);
  const [actor, setActor] = useState(null);
  const [actorMovies, setActorMovies] = useState([]);
  const [actorLoading, setActorLoading] = useState(false);
  const { isInList, setIsInList, check, toggle } = useMyList();
  const { prewarm, cancelPrewarm } = useStreamPrewarm();

  const toggleMyList = () => toggle({ ...data, kind: "tv" });

  const openActor = async (c) => {
    setActor(c);
    setActorMovies([]);
    setActorLoading(true);
    try {
      setActorMovies(await fetchPersonMovies(c.id));
    } catch (err) {
      console.error("Error fetching actor movies:", err);
    } finally {
      setActorLoading(false);
    }
  };

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && setActor(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!id) return;
    (async () => {
      try {
        setLoading(true);
        setError(null);
        const detail = await fetchTvDetail(id);
        setData(detail);
        window.scrollTo(0, 0);
        setIsInList(check(detail.id, "tv"));
      } catch (err) {
        console.error("Error fetching:", err);
        setError(err.message);
      } finally {
        setLoading(false);
      }
    })();
  }, [id, check, setIsInList]);

  if (loading)
    return (
      <div style={{ minHeight: "100dvh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "1.5rem" }}>
        <div className="loader-3d">
          <div className="ring ring-1" />
          <div className="ring ring-2" />
          <div className="ring ring-3" />
        </div>
        <motion.p animate={{ opacity: [0.4, 1, 0.4] }} transition={{ duration: 1.8, repeat: Infinity }} style={{ color: "#8f8b84", fontSize: "0.9rem" }}>
          {"Memuat detail series..."}
        </motion.p>
      </div>
    );

  if (error && !data)
    return (
      <div style={{ minHeight: "100dvh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "1rem", color: "#8f8b84", padding: "2rem", textAlign: "center" }}>
        <div style={{ fontSize: "1rem" }}>{"Gagal memuat detail series."}</div>
        <div style={{ fontSize: "0.8rem", opacity: 0.7 }}>{error}</div>
        <button
          onClick={() => window.location.reload()}
          style={{ marginTop: "0.5rem", padding: "10px 24px", borderRadius: "10px", background: "#e8b84b", color: "#0a0a0f", fontWeight: 700, border: "none", cursor: "pointer" }}
        >
          {"Coba lagi"}
        </button>
      </div>
    );

  if (!data)
    return (
      <div style={{ minHeight: "100dvh", display: "flex", alignItems: "center", justifyContent: "center", color: "#8f8b84" }}>
        {"Data tidak ditemukan."}
      </div>
    );

  const cover = backdropUrl(data.backdrop_path) || imgUrl(data.poster_path, "w780");
  const trailer = getTrailerEmbed(data);

  return (
    <div style={{ minHeight: "100dvh", color: "#FAF7F0", display: "flex", flexDirection: "column" }}>
      <DetailHero
        data={data}
        cover={cover}
        trailer={trailer}
        season={season}
        setSeason={setSeason}
        episode={episode}
        setEpisode={setEpisode}
        onPlay={() => setPlayerOpen(true)}
        isInList={isInList}
        toggleMyList={toggleMyList}
        onPrewarm={prewarm}
        onCancelPrewarm={cancelPrewarm}
      />

      <div style={{ maxWidth: "1280px", margin: "0 auto", padding: "3rem 2rem 4rem", flex: 1, overflow: "auto" }}>
        <div className="info-badge-grid" style={{ marginBottom: "3rem" }}>
          <InfoBadge label="Skor" value={data.vote_average ? data.vote_average.toFixed(1) : "N/A"} index={0} />
          {data.mdl?.mdl_score && (
            <InfoBadge label="Skor MyDramaList" value={`⭐ ${data.mdl.mdl_score}`} index={1} />
          )}
          <InfoBadge label="Musim" value={data.numberOfSeasons ? `${data.numberOfSeasons}` : "?"} index={2} />
          <InfoBadge label="Episode" value={data.numberOfEpisodes ? `${data.numberOfEpisodes}` : "?"} index={3} />
          <InfoBadge label="Status" value={data.status || "Unknown"} index={4} />
          <InfoBadge label="Tahun" value={data.year || "?"} index={5} />
          <InfoBadge label="Tipe" value="TV Series" index={6} />
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: "2rem", marginBottom: "3.5rem" }}>
          <ScrollReveal variant="fromLeft">
            <div style={{ background: "transparent", border: "none", borderRadius: "0", padding: "2rem 0", height: "100%" }}>
              {data.overview ? (
                <>
                  <SectionTitle title="Sinopsis" />
                  <p style={{ lineHeight: 1.8, color: "#A7A99E", fontSize: "0.94rem" }}>
                    {data.overview}
                  </p>
                </>
              ) : null}

              <div style={{ marginTop: "1.5rem" }}>
                <p style={{ fontSize: "0.75rem", fontWeight: 700, color: "#8f8b84", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "10px" }}>
                  {"Genre"}
                </p>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                  {data.genres?.map((g) => (
                    <Link key={g.id} to={`/genre/${g.id}/${g.name}`} style={{ textDecoration: "none" }}>
                      <span className="genre-pill">{g.name}</span>
                    </Link>
                  ))}
                </div>
              </div>

              {data.mdl?.mdl_tags?.length > 0 && (
                <div style={{ marginTop: "1.5rem" }}>
                  <p style={{ fontSize: "0.75rem", fontWeight: 700, color: "#8f8b84", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "10px" }}>
                    {"MDL Tags"}
                  </p>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                    {data.mdl.mdl_tags.map((t) => (
                      <span key={t} className="text-xs px-2 py-1 bg-blue-900 text-blue-100 rounded-full mr-2" style={{ fontSize: "0.72rem", padding: "4px 10px", background: "rgba(30,58,138,0.35)", color: "#93C5FD", borderRadius: "999px" }}>
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {Array.isArray(data.naver_news) && data.naver_news.length > 0 && (
                <div style={{ marginTop: "1.5rem" }}>
                  <p style={{ fontSize: "0.75rem", fontWeight: 700, color: "#8f8b84", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "10px" }}>
                    {"Buzz Lokal Korea (Naver)"}
                  </p>
                  <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                    {data.naver_news.slice(0, 3).map((n, i) => (
                      <a
                        key={i}
                        href={n.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          display: "block",
                          padding: "12px 14px",
                          background: "rgba(255,255,255,0.04)",
                          border: "1px solid rgba(255,255,255,0.08)",
                          borderRadius: "12px",
                          textDecoration: "none",
                          transition: "background 0.2s ease",
                        }}
                        onMouseEnter={(e) => (e.currentTarget.style.background = "rgba(255,255,255,0.08)")}
                        onMouseLeave={(e) => (e.currentTarget.style.background = "rgba(255,255,255,0.04)")}
                      >
                        <span
                          style={{ color: "#93C5FD", fontWeight: 600, fontSize: "0.88rem", display: "block", marginBottom: "4px" }}
                          dangerouslySetInnerHTML={{ __html: n.title }}
                        />
                        <span
                          style={{ color: "#A7A99E", fontSize: "0.8rem", lineHeight: 1.5, display: "block" }}
                          dangerouslySetInnerHTML={{ __html: n.description }}
                        />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </ScrollReveal>
        </div>

        {data.cast?.length > 0 && (
          <div style={{ marginBottom: "3.5rem" }}>
            <SectionTitle title="Pemeran" />
            <div style={{ display: "flex", gap: "14px", overflowX: "auto", paddingBottom: "16px" }} className="scrollbar-hide">
              {data.cast.map((c, i) => (
                <button
                  key={c.id}
                  onClick={() => openActor(c)}
                  style={{
                    width: "140px",
                    flexShrink: 0,
                    background: "transparent",
                    border: "none",
                    borderRadius: "14px",
                    overflow: "hidden",
                    cursor: "pointer",
                    padding: 0,
                    textAlign: "left",
                    transition: "transform 0.2s ease",
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.transform = "translateY(-4px)")}
                  onMouseLeave={(e) => (e.currentTarget.style.transform = "translateY(0)")}
                >
                  <div style={{ height: "190px", overflow: "hidden", position: "relative" }}>
                    <img
                      src={c.profile_path ? imgUrl(c.profile_path, "w342") : fallbackImg(140, 190)}
                      alt={c.name || "Actor"}
                      style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "top" }}
                      loading="lazy"
                    />
                    <div style={{ position: "absolute", inset: 0, background: "linear-gradient(to top, rgba(10,10,15,0.9) 0%, transparent 60%)" }} />
                  </div>
                  <div style={{ padding: "8px", textAlign: "center", background: "transparent" }}>
                    <p style={{ fontSize: "0.78rem", fontWeight: 700, color: "#F4F2EB", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {c.name || "Unknown"}
                    </p>
                    <p style={{ fontSize: "0.68rem", color: "#8f8b84", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", marginTop: "2px" }}>
                      {c.character}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {data.similar?.length > 0 && (
          <div>
            <SectionTitle title="Series Serupa" />
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", gap: "1.25rem" }}>
              {data.similar.slice(0, 10).map((m, i) => (
                <MovieCard key={m.id} movie={m} kind="tv" />
              ))}
            </div>
          </div>
        )}
      </div>

      {}
      {actor && (
        <div
          onClick={() => setActor(null)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 200,
            background: "rgba(4,8,8,0.85)",
            backdropFilter: "blur(8px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "2rem",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: "900px",
              maxHeight: "85dvh",
              overflowY: "auto",
              background: "#0E1616",
              border: "1px solid rgba(255,255,255,0.1)",
              borderRadius: "20px",
              padding: "2rem",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "1.25rem", marginBottom: "1.5rem" }}>
              {actor.profile_path && (
                <img
                  src={imgUrl(actor.profile_path, "w342")}
                  alt={actor.name}
                  style={{ width: "72px", height: "72px", borderRadius: "50%", objectFit: "cover", objectPosition: "top" }}
                />
              )}
              <div style={{ flex: 1 }}>
                <h2 style={{ fontSize: "1.4rem", fontWeight: 800, color: "#FAF7F0", margin: 0 }}>{actor.name}</h2>
                <p style={{ fontSize: "0.8rem", color: "#8f8b84", margin: "4px 0 0" }}>Film yang dibintangi</p>
              </div>
              <button
                onClick={() => setActor(null)}
                style={{
                  background: "transparent",
                  border: "1px solid rgba(255,255,255,0.25)",
                  color: "#FAF7F0",
                  borderRadius: "50%",
                  width: "36px",
                  height: "36px",
                  cursor: "pointer",
                  fontSize: "1rem",
                  flexShrink: 0,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <X weight="bold" size={20} />
              </button>
            </div>

            {actorLoading ? (
              <p style={{ color: "#8f8b84", textAlign: "center", padding: "2rem" }}>Memuat film...</p>
            ) : actorMovies.length === 0 ? (
              <p style={{ color: "#8f8b84", textAlign: "center", padding: "2rem" }}>Tidak ada film ditemukan.</p>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(130px, 1fr))", gap: "1rem" }}>
                {actorMovies.map((m) => (
                  <Link key={m.id} to={`/movie/${m.id}`} onClick={() => setActor(null)} style={{ textDecoration: "none" }}>
                    <div style={{ borderRadius: "12px", overflow: "hidden", background: "transparent", border: "none" }}>
                      <div style={{ aspectRatio: "2/3", overflow: "hidden", background: "#141414" }}>
                        <img
                          src={m.poster_path ? imgUrl(m.poster_path) : fallbackImg(130, 195)}
                          alt={m.title}
                          style={{ width: "100%", height: "100%", objectFit: "cover" }}
                          loading="lazy"
                        />
                      </div>
                      <p style={{ fontSize: "0.75rem", fontWeight: 700, color: "#F4F2EB", margin: "8px 0 2px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {m.title}
                      </p>
                      <p style={{ fontSize: "0.68rem", color: "#8f8b84", margin: 0 }}>{m.year || "—"}</p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {}
      {playerOpen && (
        <PlayerModal
          movieId={data.id}
          imdbId={data.imdb_id}
          title={data.title}
          year={data.year}
          type="tv"
          season={season}
          episode={episode}
          posterPath={data.poster_path}
          onClose={() => setPlayerOpen(false)}
        />
      )}
    </div>
  );
}