// src/components/AnimeCard.jsx
import { Link } from "react-router-dom";

function AnimeCard({ anime }) {
  const image = anime.images?.jpg?.image_url || anime.images?.jpg?.large_image_url || anime.image_url;
  return (
    <Link
      to={`/anime/${anime.mal_id}`}
      className="block w-40 shrink-0 bg-slate-800/60 rounded-lg overflow-hidden shadow-md hover:shadow-lg transform hover:-translate-y-1 transition"
    >
      <div className="w-full h-56 bg-gray-700">
        <img src={image} alt={anime.title} className="w-full h-full object-cover" />
      </div>
      <div className="p-2">
        <h3 className="text-sm font-semibold text-white line-clamp-2">{anime.title}</h3>
        <p className="text-xs text-gray-300 mt-1">⭐ {anime.score ?? "N/A"} • {anime.year ?? ""}</p>
      </div>
    </Link>
  );
}

export default AnimeCard;
