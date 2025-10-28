import { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom"; // 🧩 tambahkan Link di sini
import { motion } from "framer-motion";

import {
  getAnimeDetail,
  getAnimeCharacters,
  getAnimeRecommendations,
} from "../api/jikan";

function extractYouTubeId(url) {
  if (!url) return "";
  const match = url.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([\w-]{11})/
  );
  return match ? match[1] : "";
}

function getTrailerEmbed(data) {
  if (!data?.trailer) return "";
  if (data.trailer.embed_url) return data.trailer.embed_url;
  const id = extractYouTubeId(data.trailer.url);
  if (id) return `https://www.youtube.com/embed/${id}?rel=0`;
  const query = encodeURIComponent(`${data.title} trailer`);
  return `https://www.youtube.com/embed?listType=search&list=${query}`;
}

function CharacterCard({ item }) {
  const char = item.character || {};
  const va = item.voice_actors?.[0];
  return (
    <motion.div
      whileHover={{ scale: 1.05 }}
      className="w-36 sm:w-40 shrink-0 bg-white/5 backdrop-blur-sm rounded-xl overflow-hidden shadow-lg flex flex-col transition-all duration-300 ease-in-out"
    >
      <div className="w-full h-[240px] bg-gray-800 overflow-hidden">
        <img
          src={
            char?.images?.jpg?.image_url ||
            "https://via.placeholder.com/180x240?text=No+Image"
          }
          alt={char?.name || "Character"}
          className="w-full h-full object-cover object-top"
          loading="lazy"
        />
      </div>
      <div className="p-2 flex flex-col justify-center text-center text-sm bg-black/40">
        <p className="font-semibold text-gray-100 truncate">
          {char?.name || "Unknown"}
        </p>
        {va && (
          <p className="text-xs text-gray-400 truncate mt-1">
            {va.person?.name} ({va.language})
          </p>
        )}
      </div>
    </motion.div>
  );
}

function RecommendationCard({ rec, onOpen }) {
  const entry = rec.entry || rec.recommendation || rec;
  const malId = entry?.mal_id;
  return (
    <motion.div
      whileHover={{ scale: 1.05 }}
      onClick={() => malId && onOpen(malId)}
      className="w-40 sm:w-44 shrink-0 cursor-pointer bg-gradient-to-b from-gray-800/80 to-black/60 backdrop-blur-sm rounded-xl overflow-hidden shadow-lg flex flex-col transition-all duration-300 ease-in-out"
    >
      <div className="w-full h-[240px] bg-gray-800">
        <img
          src={
            entry?.images?.jpg?.image_url ||
            "https://via.placeholder.com/180x240?text=No+Image"
          }
          alt={entry?.title || "Recommendation"}
          className="w-full h-full object-cover"
          loading="lazy"
        />
      </div>
      <div className="p-3 bg-black/50 flex items-center justify-center text-center flex-1">
        <p className="text-sm font-medium text-gray-200 line-clamp-2">
          {entry?.title || "Untitled"}
        </p>
      </div>
    </motion.div>
  );
}

export default function AnimeDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [chars, setChars] = useState([]);
  const [recs, setRecs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isLoaded, setIsLoaded] = useState(false);

  // ✅ state untuk My List
  const [isInList, setIsInList] = useState(false);

  useEffect(() => {
    if (!id) return;
    (async () => {
      try {
        setLoading(true);
        const [detail, characters, recommendations] = await Promise.all([
          getAnimeDetail(id),
          getAnimeCharacters(id),
          getAnimeRecommendations(id),
        ]);
        setData(detail);
        setChars(characters || []);
        setRecs(recommendations || []);
        setTimeout(() => setIsLoaded(true), 300);
        window.scrollTo({ top: 0, behavior: "smooth" });

        // ✅ cek apakah sudah di myList
        const savedList = JSON.parse(localStorage.getItem("myList")) || [];
        setIsInList(savedList.some((a) => a.mal_id === parseInt(id)));
      } catch (err) {
        console.error("Error fetching:", err);
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  // ✅ fungsi toggle myList
  const toggleMyList = () => {
    if (!data) return;
    const savedList = JSON.parse(localStorage.getItem("myList")) || [];

    if (isInList) {
      const updated = savedList.filter((a) => a.mal_id !== data.mal_id);
      localStorage.setItem("myList", JSON.stringify(updated));
      setIsInList(false);
    } else {
      const newAnime = {
        mal_id: data.mal_id,
        title: data.title,
        image: data.images?.jpg?.image_url || "",
      };
      savedList.push(newAnime);
      localStorage.setItem("myList", JSON.stringify(savedList));
      setIsInList(true);
    }
  };

  if (loading)
    return (
      <div className="min-h-screen flex items-center justify-center bg-black text-gray-400">
        Loading anime details...
      </div>
    );

  if (!data)
    return (
      <div className="min-h-screen flex items-center justify-center text-gray-400 bg-black">
        Data tidak ditemukan.
      </div>
    );

  const cover =
    data.images?.jpg?.large_image_url ||
    data.images?.webp?.large_image_url ||
    "";

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100 font-montserrat">
      {/* 🎬 HEADER ala Netflix */}
      <motion.div
        className="relative h-[70vh] overflow-hidden"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
      >
        <motion.img
          src={cover}
          alt={data.title}
          className="absolute inset-0 w-full h-full object-cover"
          initial={{ scale: 1.1, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 1.5, ease: "easeOut" }}
        />

        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent z-10" />

        <button
          onClick={() => {
            navigate("/");
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          className="absolute left-4 top-4 z-30 bg-yellow-400/90 hover:bg-yellow-500 text-black font-semibold px-5 py-2 rounded-lg shadow-lg transition duration-300 cursor-pointer"
        >
          ←
        </button>

        <motion.div
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1 }}
          className="absolute left-0 bottom-0 z-20 w-full bg-gradient-to-t from-black/80 via-black/40 to-transparent p-10"
        >
          <div className="max-w-3xl">
            <h1 className="text-5xl font-extrabold text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
              {data.title}
            </h1>
            {data.title_japanese && (
              <p className="italic text-gray-300 text-lg mt-2">
                {data.title_japanese}
              </p>
            )}
            <p className="text-gray-200 mt-3 text-base leading-relaxed max-w-2xl drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)]">
              {data.synopsis?.split(" ").slice(0, 35).join(" ")}...
            </p>

            <div className="flex gap-3 mt-5">
              <button
                onClick={() => window.open(data.url, "_blank")}
                className="bg-white text-black font-semibold px-6 py-2 rounded-lg flex items-center gap-2 hover:bg-gray-200 transition-all duration-300 ease-in-out"
              >
                ▶ Play
              </button>
              <button
                onClick={toggleMyList}
                className={`${
                  isInList
                    ? "bg-green-500 text-white"
                    : "bg-white/20 text-white border border-white/30"
                } font-semibold px-6 py-2 rounded-lg hover:scale-105 transition-all duration-300 ease-in-out`}
              >
                {isInList ? "✓ Added to My List" : "+ My List"}
              </button>
            </div>
          </div>
        </motion.div>
      </motion.div>

      {/* MAIN CONTENT */}
      <section className="bg-black px-10 py-12 text-white">
        <div className="grid grid-cols-1 lg:grid-cols-[2fr_1fr] gap-10 items-start">
          <div>
            <h2 className="text-2xl font-bold mb-4">📖 Synopsis</h2>
            <p className="leading-relaxed text-justify">
              {data.synopsis || "No synopsis available."}
            </p>
          </div>

          {/* 🧩 Anime Info dengan link genre & status */}
          <div>
            <h2 className="text-2xl font-bold mb-4">🎬 Anime Info</h2>
            <ul className="space-y-2 text-sm">
              <li>⭐ <b>Score:</b> {data.score || "N/A"}</li>
              <li>🎞️ <b>Episodes:</b> {data.episodes || "?"}</li>
              <li>
                🧭 <b>Status:</b>{" "}
                <Link
                  to={`/status/${encodeURIComponent(data.status)}`}
                  className="text-red-400 hover:underline"
                >
                  {data.status || "Unknown"}
                </Link>
              </li>
              <li>
                🏷️ <b>Genres:</b>{" "}
                {data.genres?.map((g, i) => (
                  <span key={g.mal_id}>
                    <Link
                      to={`/genre/${g.mal_id}/${g.name}`}
                      className="text-red-400 hover:underline"
                    >
                      {g.name}
                    </Link>
                    {i < data.genres.length - 1 && ", "}
                  </span>
                )) || "Unknown"}
              </li>
            </ul>

            {data.trailer && (
              <div className="mt-5">
                <iframe
                  className="w-full aspect-video rounded-xl border-0"
                  src={getTrailerEmbed(data)}
                  title="Trailer"
                  allowFullScreen
                ></iframe>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* CHARACTERS */}
      {chars.length > 0 && (
        <section className="mt-12 px-10">
          <h3 className="text-xl font-bold mb-3 text-blue-300">
            🧑‍🤝‍🧑 Characters & Voice Actors
          </h3>
          <div className="flex gap-4 overflow-x-auto pb-4 scrollbar-hide">
            {chars.map((c, i) => (
              <CharacterCard key={i} item={c} />
            ))}
          </div>
        </section>
      )}

      {/* RECOMMENDATIONS */}
      {recs.length > 0 && (
        <section className="pb-10 mt-10 px-10">
          <h3 className="text-xl font-bold mb-3 text-pink-300">
            ✨ Recommendations
          </h3>
          <div className="flex gap-4 overflow-x-auto pb-4 scrollbar-hide">
            {recs.map((r, i) => (
              <RecommendationCard
                key={i}
                rec={r}
                onOpen={(malId) => navigate(`/anime/${malId}`)}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
