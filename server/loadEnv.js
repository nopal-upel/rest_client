// server/loadEnv.js — load .env SEBELUM module lain dievaluasi (ESM hoisting).
// Import ini harus jadi import PERTAMA di server.js.
try {
  process.loadEnvFile();
} catch {
  // .env tidak ada — lanjut dengan env shell
}