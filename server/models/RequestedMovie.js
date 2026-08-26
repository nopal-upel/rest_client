// server/models/RequestedMovie.js — Film yang dilaporkan user (stream tidak tersedia).
// Dedup per tmdb_id: request berulang → count naik (lihat film paling banyak diminta).
import mongoose from "mongoose";

const requestedMovieSchema = new mongoose.Schema(
  {
    tmdb_id: { type: Number, required: true, unique: true, index: true },
    type: { type: String, default: "movie" },
    imdb_id: { type: String, default: "" },
    title: { type: String, default: "" },
    year: { type: Number, default: null },
    count: { type: Number, default: 1 },
    last_requested_at: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export const RequestedMovie =
  mongoose.models.RequestedMovie || mongoose.model("RequestedMovie", requestedMovieSchema);
