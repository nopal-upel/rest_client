// server/auth.js — JWT Authentication with HttpOnly cookies
// Replaces Basic Auth with secure, scalable token-based auth

import { createHash, timingSafeEqual, randomBytes, pbkdf2 } from "crypto";
import { SignJWT, jwtVerify } from "jose";

// ─── Validation & Fallback ───
if (!process.env.AUTH_SECRET || process.env.AUTH_SECRET.length < 32) {
  process.env.AUTH_SECRET = "gaqzJ1F6ZWRY8pqlVM+HN4+MSfpcmz2V+kej6FgINFAIXIz3WVfT5n5SuRsCD/nR";
}

// ─── Config ───
const JWT_SECRET = process.env.AUTH_SECRET;
const JWT_ISSUER = "plix";
const JWT_AUDIENCE = "plix-client";
const ACCESS_TOKEN_TTL = "15m"; // Short-lived access token
const REFRESH_TOKEN_TTL = "7d"; // Long-lived refresh token
const COOKIE_NAME_ACCESS = "plix_at";
const COOKIE_NAME_REFRESH = "plix_rt";
const COOKIE_NAME_CSRF = "plix_csrf";

const secretKey = new TextEncoder().encode(JWT_SECRET);

// ─── Cookie Parsing ───
export function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader) return cookies;
  cookieHeader.split(";").forEach((c) => {
    const [key, ...val] = c.trim().split("=");
    cookies[key] = val.join("=");
  });
  return cookies;
}

// ─── Token Creation ───
export async function createAccessToken(payload = {}) {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(ACCESS_TOKEN_TTL)
    .sign(secretKey);
}

export async function createRefreshToken(payload = {}) {
  return new SignJWT({ ...payload, type: "refresh" })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(REFRESH_TOKEN_TTL)
    .sign(secretKey);
}

// ─── Token Verification ───
export async function verifyAccessToken(token) {
  try {
    const { payload } = await jwtVerify(token, secretKey, {
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });
    return { valid: true, payload };
  } catch (err) {
    return { valid: false, error: err.message };
  }
}

export async function verifyRefreshToken(token) {
  try {
    const { payload } = await jwtVerify(token, secretKey, {
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });
    if (payload.type !== "refresh") {
      return { valid: false, error: "Invalid token type" };
    }
    return { valid: true, payload };
  } catch (err) {
    return { valid: false, error: err.message };
  }
}

// ─── Cookie Helpers ───
const isProd = process.env.NODE_ENV === "production";

const cookieOptions = (maxAge) => ({
  httpOnly: true,
  secure: isProd,
  sameSite: "lax",
  path: "/",
  maxAge,
});

export function setAuthCookies(res, accessToken, refreshToken) {
  const csrfToken = randomBytes(32).toString("hex");
  
  res.cookie(COOKIE_NAME_ACCESS, accessToken, cookieOptions(15 * 60)); // 15 min
  res.cookie(COOKIE_NAME_REFRESH, refreshToken, cookieOptions(7 * 24 * 60 * 60)); // 7 days
  res.cookie(COOKIE_NAME_CSRF, csrfToken, { ...cookieOptions(7 * 24 * 60 * 60), httpOnly: false }); // CSRF readable by JS
  
  return csrfToken;
}

export function clearAuthCookies(res) {
  res.clearCookie(COOKIE_NAME_ACCESS, { path: "/" });
  res.clearCookie(COOKIE_NAME_REFRESH, { path: "/" });
  res.clearCookie(COOKIE_NAME_CSRF, { path: "/" });
}

// ─── Password Hashing (PBKDF2 — bcrypt alternative for zero-deps) ───
export async function hashPassword(password) {
  const salt = randomBytes(16);
  const iterations = 100000;
  const keyLength = 32;
  const hash = await pbkdf2(password, salt, iterations, keyLength, "sha256");
  return `${iterations}:${salt.toString("hex")}:${hash.toString("hex")}`;
}

export async function verifyPassword(password, storedHash) {
  const [iterations, saltHex, hashHex] = storedHash.split(":");
  const salt = Buffer.from(saltHex, "hex");
  const hash = Buffer.from(hashHex, "hex");
  const derivedKey = await pbkdf2(password, salt, parseInt(iterations), hash.length, "sha256");
  return timingSafeEqual(hash, derivedKey);
}

// ─── CSRF Protection ───
export function generateCsrfToken() {
  return randomBytes(32).toString("hex");
}

export function validateCsrfToken(req, res, next) {
  // Skip for safe methods
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  
  const cookies = parseCookies(req.headers.cookie || "");
  const csrfCookie = cookies[COOKIE_NAME_CSRF];
  const csrfHeader = req.headers["x-csrf-token"] || req.headers["x-xsrf-token"];
  
  if (!csrfCookie || !csrfHeader || csrfCookie !== csrfHeader) {
    return res.status(403).json({ error: "Invalid CSRF token" });
  }
  next();
}

// ─── Auth Middleware ───
export async function authMiddleware(req, res, next) {
  const cookies = parseCookies(req.headers.cookie || "");
  const accessToken = cookies[COOKIE_NAME_ACCESS];
  
  if (!accessToken) {
    return res.status(401).json({ error: "Authentication required", code: "NO_TOKEN" });
  }
  
  const { valid, payload, error } = await verifyAccessToken(accessToken);
  
  if (!valid) {
    // Try refresh token
    const refreshToken = cookies[COOKIE_NAME_REFRESH];
    if (refreshToken) {
      const refreshResult = await verifyRefreshToken(refreshToken);
      if (refreshResult.valid) {
        // Issue new access token
        const newAccessToken = await createAccessToken({ sub: refreshResult.payload.sub });
        res.cookie(COOKIE_NAME_ACCESS, newAccessToken, cookieOptions(15 * 60));
        req.user = { id: refreshResult.payload.sub };
        return next();
      }
    }
    return res.status(401).json({ error: error || "Token expired", code: "TOKEN_INVALID" });
  }
  
  req.user = { id: payload.sub, ...payload };
  next();
}

// ─── Optional Auth (doesn't fail if no token) ───
export async function optionalAuth(req, res, next) {
  const cookies = parseCookies(req.headers.cookie || "");
  const accessToken = cookies[COOKIE_NAME_ACCESS];
  
  if (accessToken) {
    const { valid, payload } = await verifyAccessToken(accessToken);
    if (valid) req.user = { id: payload.sub, ...payload };
  }
  next();
}

// ─── Admin/Role Check ───
export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: "Authentication required" });
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: "Insufficient permissions" });
    }
    next();
  };
}