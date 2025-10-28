export default function GenreFilter({ onSelectGenre }) {
  const genres = [
    { id: "", name: "All Genres" },
    { id: 1, name: "Action" },
    { id: 2, name: "Adventure" },
    { id: 4, name: "Comedy" },
    { id: 8, name: "Drama" },
    { id: 10, name: "Fantasy" },
    { id: 14, name: "Horror" },
    { id: 22, name: "Romance" },
    { id: 24, name: "Sci-Fi" },
  ];

  return (
    <select
  onChange={(e) => onSelectGenre(e.target.value)}
  className="custom-genre"
>
  <option value="">All Genres</option>
  <option value="1">Action</option>
  <option value="2">Adventure</option>
  <option value="4">Comedy</option>
  <option value="8">Drama</option>
  <option value="10">Fantasy</option>
  <option value="14">Horror</option>
  <option value="22">Romance</option>
  <option value="24">Sci-Fi</option>
</select>

  );
}
