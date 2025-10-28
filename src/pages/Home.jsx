import { useEffect, useState, useRef } from "react";
import Slider from "react-slick";
import {
  getTopAnime,
  getTopRatedAnime,
  getUpcomingAnime,
  getAnimeByGenre,
  getSearchAnime,
} from "../api/jikan";
import AnimeCard from "../components/AnimeCard";

export default function Home() {
  const [animeList, setAnimeList] = useState([]);
  const [featured, setFeatured] = useState([]);
  const [category, setCategory] = useState("home");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [showSearchPopup, setShowSearchPopup] = useState(false);
  const [showGenreList, setShowGenreList] = useState(false);
  const [selectedGenre, setSelectedGenre] = useState(null);
  const totalPages = 5;

  const searchRef = useRef(null);
  const genreRef = useRef(null);

  const sliderSettings = {
    dots: true,
    infinite: true,
    speed: 1200,
    slidesToShow: 1,
    slidesToScroll: 1,
    autoplay: true,
    autoplaySpeed: 4500,
    fade: true,
    pauseOnHover: false,
  };

  const fetchFeaturedAnime = async () => {
    const data = await getTopAnime();
    setFeatured(data.slice(0, 6));
  };

  const fetchAnime = async () => {
    setLoading(true);
    let data = [];

    if (selectedGenre) {
      data = await getAnimeByGenre(selectedGenre);
    } else if (category === "trending" || category === "home") {
      data = await getTopAnime(page);
    } else if (category === "top-rated") {
      data = await getTopRatedAnime(page);
    } else if (category === "upcoming") {
      data = await getUpcomingAnime(page);
    }

    setTimeout(() => {
      setAnimeList(data);
      setLoading(false);
    }, 600);
  };

  const handleSearch = async (e) => {
    const value = e.target.value;
    setSearchTerm(value);

    if (value.trim().length > 1) {
      const results = await getSearchAnime(value);
      setSearchResults(results);
      setShowSearchPopup(true);
    } else {
      setShowSearchPopup(false);
    }
  };

  const genres = [
    { id: 1, name: "Action" },
    { id: 2, name: "Adventure" },
    { id: 4, name: "Comedy" },
    { id: 8, name: "Drama" },
    { id: 10, name: "Fantasy" },
    { id: 14, name: "Horror" },
    { id: 22, name: "Romance" },
    { id: 24, name: "Sci-Fi" },
  ];

  const handleSelectGenre = (genreId) => {
    setSelectedGenre(genreId);
    setShowGenreList(false);
  };

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (
        searchRef.current &&
        !searchRef.current.contains(e.target) &&
        !e.target.closest("input")
      ) {
        setShowSearchPopup(false);
      }
      if (
        genreRef.current &&
        !genreRef.current.contains(e.target) &&
        !e.target.closest("button")
      ) {
        setShowGenreList(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    fetchFeaturedAnime();
    fetchAnime();
  }, [category, page, selectedGenre]);

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 relative">
      {/* 🎞️ SLIDER */}
      <div className="mb-8 rounded-xl overflow-hidden shadow-lg">
        <Slider {...sliderSettings}>
          {featured.map((anime) => (
            <div key={anime.mal_id} className="relative">
              <img
                src={anime.images.jpg.large_image_url}
                alt={anime.title}
                className="w-full h-[420px] object-cover brightness-75"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent p-8 flex flex-col justify-end">
                <h2 className="text-3xl font-bold text-white">{anime.title}</h2>
                <p className="text-gray-300 text-sm max-w-2xl mt-2 line-clamp-3">
                  {anime.synopsis || "No synopsis available."}
                </p>
              </div>
            </div>
          ))}
        </Slider>
      </div>

      {/* 🔍 SEARCH + GENRE + CATEGORY */}
      <div className="flex flex-wrap justify-between items-center mb-8 relative">
        <div className="flex gap-2 items-center relative">
          <input
            type="text"
            placeholder="Search anime..."
            value={searchTerm}
            onChange={handleSearch}
            className="bg-gray-800 text-gray-200 px-4 py-2 rounded-lg w-64 focus:outline-none"
          />
          <button
            onClick={() => setShowGenreList(!showGenreList)}
            className="px-4 py-2 bg-gray-800 hover:bg-gray-700 rounded-lg text-gray-200"
          >
            🎭 Genre
          </button>

          {/* 🎭 GENRE POPUP */}
          {showGenreList && (
            <div
              ref={genreRef}
              className="absolute top-12 left-0 bg-black/70 backdrop-blur-md p-4 rounded-xl shadow-xl grid grid-cols-2 sm:grid-cols-4 gap-3 z-40 animate-fadeIn"
            >
              {genres.map((genre) => (
                <button
                  key={genre.id}
                  onClick={() => handleSelectGenre(genre.id)}
                  className="bg-gray-800 hover:bg-green-500 hover:text-white px-3 py-2 rounded-lg text-gray-200 transition-all text-sm"
                >
                  {genre.name}
                </button>
              ))}
            </div>
          )}

          {/* 🔍 SEARCH POPUP */}
          {showSearchPopup && (
            <div
              ref={searchRef}
              className="absolute top-12 left-0 w-[480px] bg-black/80 backdrop-blur-md rounded-xl p-4 z-50 shadow-xl animate-fadeIn"
            >
              <h3 className="text-white font-semibold mb-3">Search Results</h3>
              <div className="grid grid-cols-2 gap-3">
                {searchResults.length > 0 ? (
                  searchResults.slice(0, 6).map((anime) => (
                    <AnimeCard key={anime.mal_id} anime={anime} />
                  ))
                ) : (
                  <p className="text-gray-300 text-center col-span-full">
                    No results found.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        {/* 🏷️ CATEGORY BUTTONS */}
        <div className="flex flex-wrap gap-2 mt-4 sm:mt-0">
          {[
            { key: "trending", label: "🔥 Trending" },
            { key: "top-rated", label: "⭐ Top Rated" },
            { key: "upcoming", label: "⏳ Upcoming" },
          ].map((btn) => (
            <button
              key={btn.key}
              onClick={() => {
                setCategory(btn.key);
                setSelectedGenre(null);
                setPage(1);
              }}
              className={`px-4 py-2 rounded-lg text-sm transition-all duration-300 ${
                category === btn.key
                  ? "bg-green-500 text-white shadow-lg"
                  : "bg-gray-800 hover:bg-gray-700 text-gray-300"
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>
      </div>

      {/* 🎞️ ANIME LIST */}
      {loading ? (
        <div className="flex justify-center items-center py-24">
          <div className="relative w-14 h-14">
            <div className="absolute inset-0 border-4 border-green-500 border-t-transparent rounded-full animate-spin"></div>
            <div className="absolute inset-2 border-4 border-gray-700 border-t-transparent rounded-full animate-spin-slow"></div>
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-6 transition-all duration-300">
            {animeList?.map((anime) => (
              <AnimeCard key={anime.mal_id} anime={anime} />
            ))}
          </div>

          {/* Pagination */}
          <div className="flex justify-center items-center gap-4 mt-10">
            <button
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
              className="px-4 py-2 bg-gray-800 hover:bg-gray-700 rounded-lg disabled:opacity-50"
            >
              Prev
            </button>
            <span className="text-gray-300">Page {page}</span>
            <button
              disabled={page === totalPages}
              onClick={() => setPage(page + 1)}
              className="px-4 py-2 bg-gray-800 hover:bg-gray-700 rounded-lg disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </>
      )}
    </div>
  );
}
