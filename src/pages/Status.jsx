// src/pages/Status.jsx
import { useParams, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { getAnimeByStatus } from "../api/jikan";

export default function StatusPage() {
  const { status } = useParams();
  const navigate = useNavigate();
  const [animes, setAnimes] = useState([]);
  const [loading, setLoading] = useState(true);

  // mapping status dari UI ke format API
  const statusMap = {
    "Finished Airing": "complete",
    "Currently Airing": "airing",
    "Not yet aired": "upcoming",
  };

  useEffect(() => {
    async function fetchData() {
      setLoading(true);
      const mappedStatus = statusMap[decodeURIComponent(status)] || status;
      const data = await getAnimeByStatus(mappedStatus);
      setAnimes(data);
      setLoading(false);
    }
    fetchData();
  }, [status]);

  return (
    <div className="p-6">
      <button
        onClick={() => navigate(-1)}
        className="bg-yellow-500 hover:bg-yellow-600 text-black font-semibold px-4 py-2 rounded-md mb-4"
      >
        ← Back
      </button>

      <h1 className="text-2xl font-bold text-green-400 mb-6">
        📺 Status: {decodeURIComponent(status)}
      </h1>

      {loading ? (
        <div className="flex justify-center py-10">
          <div className="w-10 h-10 border-4 border-gray-300 border-t-transparent rounded-full animate-spin"></div>
        </div>
      ) : animes.length > 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
          {animes.map((anime) => (
            <div
              key={anime.mal_id}
              onClick={() => navigate(`/anime/${anime.mal_id}`)}
              className="cursor-pointer bg-neutral-800 rounded-xl overflow-hidden shadow hover:scale-105 hover:shadow-lg transition-all duration-300"
            >
              <img
                src={anime.images.jpg.image_url}
                alt={anime.title}
                className="w-full h-44 object-cover"
                loading="lazy"
              />
              <p className="text-sm text-center p-2 line-clamp-2 font-medium">
                {anime.title}
              </p>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-gray-400">No anime found with this status.</p>
      )}
    </div>
  );
}
