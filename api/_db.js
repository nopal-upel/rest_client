// Shared MongoDB connection caching for Vercel Serverless Functions
import mongoose from "mongoose";

let cached = null;

export async function connectDb() {
  if (cached && cached.connection.readyState === 1) {
    return cached.connection;
  }
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI not set");
  }
  const conn = await mongoose.createConnection(uri, {
    serverSelectionTimeoutMS: 5000,
    maxPoolSize: 10,
    minPoolSize: 1,
    maxIdleTimeMS: 30000,
    socketTimeoutMS: 45000,
  }).asPromise();
  cached = { connection: conn };
  return conn;
}

export function getDb() {
  if (!cached || cached.connection.readyState !== 1) {
    throw new Error("DB not connected");
  }
  return cached.connection.db;
}