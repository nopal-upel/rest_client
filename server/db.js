// server/db.js — Koneksi Mongoose ke MongoDB (graceful: tidak crash jika DB mati).
import mongoose from "mongoose";

const MONGODB_URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/plix";

let dbReady = false;

export function isDbReady() {
  return dbReady;
}

export async function connectDb() {
  if (dbReady) return true;
  try {
    await mongoose.connect(MONGODB_URI, {
      serverSelectionTimeoutMS: 10000,
      connectTimeoutMS: 10000,
      socketTimeoutMS: 45000,
      bufferCommands: false,
      maxPoolSize: 10,
      minPoolSize: 2,
      heartbeatFrequencyMS: 10000,
      retryWrites: true,
      retryReads: true,
    });
    dbReady = true;
    console.log(`MongoDB connected — ${mongoose.connection.name} (${MONGODB_URI})`);
  } catch (err) {
    dbReady = false;
    console.warn(
      `MongoDB unavailable (${err.message}) — fallback in-memory, tanpa persistensi. ` +
        `Set MONGODB_URI di .env untuk mengaktifkan.`
    );
  }
  mongoose.connection.on("disconnected", () => {
    dbReady = false;
    console.warn("MongoDB disconnected — fallback in-memory");
  });
  mongoose.connection.on("reconnected", () => {
    dbReady = true;
    console.log("MongoDB reconnected");
  });
  mongoose.connection.on("error", (err) => {
    console.error("MongoDB error:", err.message);
  });
  return dbReady;
}