import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";

export default function MyList() {
  const [list, setList] = useState([]);
  const navigate = useNavigate();

  // Ambil data dari localStorage
  useEffect(() => {
    const saved = JSON.parse(localStorage.getItem("myList")) || [];
    setList(saved);
  }, []);

  // Hapus anime dari list
  const removeFromList = (mal_id) => {
    const updated = list.filter((a) => a.mal_id !== mal_id);
    setList(updated);
    localStorage.setItem("myList", JSON.stringify(updated));
  };

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100 font-montserrat p-6">
      <div className="flex items-center justify-between mb-8">
        <h1 className="text-3xl font-extrabold text-green-400">💾 My Anime List</h1>
        <button
          onClick={() => navigate("/")}
          className="bg-yellow-400 hover:bg-yellow-500 text-black font-semibold px-4 py-2 rounded-lg shadow-md transition-all"
        >
          ← Back to Home
        </button>
      </div>

      {list.length === 0 ? (
        <p className="text-gray-400 text-lg mt-10 text-center">
          You haven’t added any anime yet.  
          Go to a detail page and click “+ My List”!
        </p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-6">
          {list.map((anime, i) => (
            <motion.div
              key={anime.mal_id || i}
              whileHover={{ scale: 1.05 }}
              className="bg-gradient-to-b from-gray-800/80 to-black/70 rounded-xl overflow-hidden shadow-lg hover:shadow-2xl transition-all duration-300"
            >
              <img
                src={anime.image || "https://via.placeholder.com/300x400?text=No+Image"}
                alt={anime.title}
                className="w-full h-60 object-cover cursor-pointer"
                onClick={() => navigate(`/anime/${anime.mal_id}`)}
              />
              <div className="p-3 flex flex-col justify-between">
                <h2 className="text-sm font-semibold line-clamp-2 mb-2 text-center">
                  {anime.title}
                </h2>
                <button
                  onClick={() => removeFromList(anime.mal_id)}
                  className="bg-red-500 hover:bg-red-600 text-white text-sm font-semibold px-3 py-1 rounded-md transition-all"
                >
                  Remove
                </button>
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}
