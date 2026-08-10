// server/models/Media.js — Aggregator Master: relasi ID antar API (TMDB/MDL/Naver/IMDB).
import mongoose from "mongoose";

const mediaSchema = new mongoose.Schema(
  {
    tmdb_id: { type: String, required: true, unique: true, index: true },
    mdl_id: { type: String, default: null },
    imdb_id: { type: String, default: null },
    type: { type: String, enum: ["movie", "tv"], required: true },
    title: { type: String, default: "" },
    original_title: { type: String, default: "" }, // krusial: pencarian bahasa asli ke Naver/MDL
    year: { type: Number, default: null }, // krusial: akurasi pencarian
    aggregated_data: { type: mongoose.Schema.Types.Mixed, default: {} }, // JSON gabungan TMDB+MDL+Naver
    last_synced_at: { type: Date, default: null }, // waktu sinkronisasi cron terakhir
  },
  { timestamps: true }
);

// Index komposit untuk lookup cepat: (type, original_title, year) — pencarian MDL/Naver
mediaSchema.index({ type: 1, original_title: 1, year: 1 });
mediaSchema.index({ imdb_id: 1 });
mediaSchema.index({ mdl_id: 1 });

export const Media = mongoose.models.Media || mongoose.model("Media", mediaSchema);