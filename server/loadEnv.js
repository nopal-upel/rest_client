// server/loadEnv.js — load .env SEBELUM module lain dievaluasi (ESM hoisting).
// Import ini harus jadi import PERTAMA di server.js.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const envPath = join(__dirname, '..', '.env');

try {
  const envContent = readFileSync(envPath, 'utf-8');
  const lines = envContent.split('\n');
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed && !trimmed.startsWith('#')) {
      const [key, ...valueParts] = trimmed.split('=');
      if (key && valueParts.length > 0) {
        const value = valueParts.join('=').replace(/^["']|["']$/g, '');
        if (!(key in process.env)) {
          process.env[key] = value;
        }
      }
    }
  }
} catch {
  // .env tidak ada — lanjut dengan env shell
}

// ─── Auth Secret Validation ───
if (!process.env.AUTH_SECRET || process.env.AUTH_SECRET.length < 32) {
  throw new Error("AUTH_SECRET is required and must be at least 32 characters long");
}