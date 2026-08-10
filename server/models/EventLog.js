// server/models/EventLog.js — Analytics event, persist ke MongoDB (fallback in-memory).
import mongoose from "mongoose";

const eventLogSchema = new mongoose.Schema(
  {
    type: { type: String, required: true, index: true },
    meta: { type: mongoose.Schema.Types.Mixed, default: {} },
    ip: { type: String, default: "" },
    t: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

// TTL: hapus otomatis setelah 30 hari
eventLogSchema.index({ t: 1 }, { expireAfterSeconds: 30 * 86400 });

export const EventLog = mongoose.models.EventLog || mongoose.model("EventLog", eventLogSchema);