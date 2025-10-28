import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { getAnimeByGenre } from "../api/jikan"; // pastikan kamu punya fungsi ini di api

export default function GenrePage() {
  const { id, name } = useParams();
  const navigate = useNavigate();
  const [animeList, setAnimeList] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    (async () => {
      try {
        setLoading(true);
        const data = await getAnimeByGenre(id);
        setAnimeList(data || []);
      } catch (err) {
        console.error("Error loading genre:", err);
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  if (loading)
    return (
      <div className="min-h-screen flex items-center justify-center bg-black text-gray-400">
        Loading genre anime...
      </div>
    );

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100 font-montserrat px-6 py-10">
      <button
        onClick={() => navigate(-1)}
        className="mb-6 bg-yellow-400/90 hover:bg-yellow-500 text-black font-semibold px-5 py-2 rounded-lg transition-all duration-300"
      >
        ← Back
      </button>

      <h1 className="text-3xl font-bold mb-8 text-yellow-400">
        🎭 Genre: {name}
      </h1>

      {animeList.length === 0 ? (
        <p className="text-gray-400">No anime found for this genre.</p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-6">
          {animeList.map((anime) => (
            <motion.div
              key={anime.mal_id}
              whileHover={{ scale: 1.05 }}
              className="bg-white/5 rounded-xl overflow-hidden shadow-lg cursor-pointer transition-all duration-300"
              onClick={() => navigate(`/anime/${anime.mal_id}`)}
            >
              <img
                src={
                  anime.images?.jpg?.large_image_url ||
                  "https://via.placeholder.com/300x400?text=No+Image"
                }
                alt={anime.title}
                className="w-full h-64 object-cover"
                loading="lazy"
              />
              <div className="p-3 text-center">
                <p className="text-sm font-semibold line-clamp-2">
                  {anime.title}
                </p>
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}
