import { useState, useEffect, useRef } from "react";
import { Search, X } from "lucide-react";
import { getSearchAnime } from "../api/jikan";
import { useNavigate } from "react-router-dom";

export default function SearchBar() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [showPopup, setShowPopup] = useState(false);
  const [loading, setLoading] = useState(false); // 🔹 spinner state
  const popupRef = useRef(null);
  const navigate = useNavigate();

  // Tutup popup kalau klik di luar area
  useEffect(() => {
    function handleClickOutside(e) {
      if (popupRef.current && !popupRef.current.contains(e.target)) {
        setShowPopup(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Search anime
  const handleSearch = async (e) => {
    const value = e.target.value;
    setQuery(value);

    if (value.trim().length > 1) {
      setLoading(true);
      const data = await getSearchAnime(value);
      setResults(data || []);
      setLoading(false);
      setShowPopup(true);
    } else {
      setShowPopup(false);
    }
  };

  // Klik anime → buka halaman detail
  const handleSelect = (id) => {
    setShowPopup(false);
    setQuery("");
    navigate(`/anime/${id}`);
  };

  return (
    <div className="relative w-full sm:w-72">
      <form className="flex items-center bg-neutral-800 rounded-full px-4 py-2 shadow-inner focus-within:ring-2 ring-red-500 transition-all">
        <Search className="text-gray-400 mr-2" size={18} />
        <input
          type="text"
          placeholder="Search anime..."
          value={query}
          onChange={handleSearch}
          className="bg-transparent outline-none text-sm text-white placeholder-gray-400 w-full"
        />
      </form>

      {/* 🔹 Popup hasil pencarian */}
      {showPopup && (
        <div
          className="fixed inset-0 bg-black/70 flex justify-center items-start z-40 animate-fadeIn"
          style={{ paddingTop: "10vh" }}
        >
          <div
            ref={popupRef}
            className="bg-neutral-900 rounded-2xl shadow-2xl w-11/12 sm:w-3/4 lg:w-1/2 max-h-[70vh] overflow-y-auto p-4 relative"
          >
            <button
              onClick={() => setShowPopup(false)}
              className="absolute top-3 right-3 text-gray-400 hover:text-white"
            >
              <X size={20} />
            </button>

            <h2 className="text-lg font-semibold mb-4">
              🔍 Search Results for "{query}"
            </h2>

            {/* 🔄 Spinner saat loading */}
            {loading ? (
              <div className="flex justify-center items-center py-10">
                <div className="loader"></div>
              </div>
            ) : results.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                {results.map((anime) => (
                  <div
                    key={anime.mal_id}
                    onClick={() => handleSelect(anime.mal_id)}
                    className="bg-neutral-800 rounded-xl overflow-hidden shadow hover:scale-105 hover:shadow-lg transition-all cursor-pointer"
                  >
                    <img
                      src={anime.images?.jpg?.image_url}
                      alt={anime.title}
                      className="w-full h-44 object-cover"
                    />
                    <p className="text-sm text-center p-2 line-clamp-2">
                      {anime.title}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-gray-400 text-center">No results found.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
