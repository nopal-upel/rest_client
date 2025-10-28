import AnimeCard from "./AnimeCard";

export default function AnimeRow({ title, animeList }) {
  return (
    <div className="space-y-3">
      <h2 className="text-xl font-semibold">{title}</h2>
      <div className="flex overflow-x-auto gap-4 scrollbar-hide">
        {animeList.map((anime, index) => (
  <AnimeCard key={`${anime.mal_id}-${index}`} anime={anime} />
))}

      </div>
    </div>
  );
}
