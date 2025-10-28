import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { getGenres } from "../api/jikan";

export default function GenrePopup({ open, onClose, onApply, initialSelected }) {
  const [genres, setGenres] = useState([]);
  const [selected, setSelected] = useState(initialSelected || null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    let mounted = true;
    (async () => {
      setLoading(true);
      const list = await getGenres();
      if (mounted) {
        // some items from API have {mal_id, name}
        setGenres(list || []);
        setLoading(false);
      }
    })();
    return () => (mounted = false);
  }, [open]);

  useEffect(() => {
    setSelected(initialSelected || null);
  }, [initialSelected, open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center">
      {/* overlay */}
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* modal content */}
      <div
        className="relative mt-20 w-[90%] max-w-2xl bg-neutral-900 rounded-2xl shadow-2xl p-5 transform transition-all duration-300 ease-out
                   animate-fadeInDown"
        role="dialog"
        aria-modal="true"
      >
        <button
          onClick={onClose}
          className="absolute right-4 top-4 text-gray-300 hover:text-white"
          aria-label="Close"
        >
          <X />
        </button>

        <h3 className="text-xl font-semibold mb-3 text-white">Filter by Genre</h3>

        {loading ? (
          <div className="flex items-center justify-center py-8">
            <div className="w-10 h-10 border-4 border-white/20 border-t-white rounded-full animate-spin" />
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-72 overflow-y-auto pr-2">
              <button
                className={`text-sm px-3 py-2 rounded-md text-left w-full ${
                  selected === null
                    ? "bg-green-600 text-white"
                    : "bg-neutral-800 text-gray-200"
                }`}
                onClick={() => setSelected(null)}
              >
                All Genres
              </button>

              {genres.map((g) => (
                <button
                  key={g.mal_id}
                  onClick={() => setSelected(g.mal_id)}
                  className={`text-sm px-3 py-2 rounded-md text-left w-full ${
                    selected === g.mal_id
                      ? "bg-green-600 text-white"
                      : "bg-neutral-800 text-gray-200"
                  }`}
                >
                  {g.name}
                </button>
              ))}
            </div>

            <div className="flex justify-end gap-3 mt-4">
              <button
                onClick={onClose}
                className="px-4 py-2 rounded-md bg-neutral-700 text-gray-200 hover:bg-neutral-600"
              >
                Cancel
              </button>

              <button
                onClick={() => {
                  onApply(selected);
                  onClose();
                }}
                className="px-4 py-2 rounded-md bg-green-500 text-white hover:bg-green-600"
              >
                Apply
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
