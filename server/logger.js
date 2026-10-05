// server/logger.js — Structured JSON logging with optional Sentry integration
// Replaces console.log with production-ready logging

import { randomBytes } from "crypto";
import { AsyncLocalStorage } from "async_hooks";

// ─── Log Levels ───
const LEVELS = {
  trace: 10,
  debug: 20,
  info: 30,
  warn: 40,
  error: 50,
  fatal: 60,
};

const currentLevel = LEVELS[process.env.LOG_LEVEL || "info"] || LEVELS.info;

// ─── Request ID tracking ───
let requestIdCounter = 0;
const als = new AsyncLocalStorage();

export function getRequestId() {
  const store = als.getStore();
  return store?.requestId || null;
}

export function generateRequestId() {
  return `req_${Date.now().toString(36)}_${randomBytes(4).toString("hex")}`;
}

// ─── Structured Logger ───
function formatLog(level, message, meta = {}) {
  const entry = {
    ts: new Date().toISOString(),
    level: level.toUpperCase(),
    msg: message,
    ...meta,
  };
  const requestId = getRequestId();
  if (requestId) entry.requestId = requestId;
  
  const levelNum = LEVELS[level];
  if (levelNum >= LEVELS.error) {
    process.stderr.write(JSON.stringify(entry) + "\n");
  } else {
    process.stdout.write(JSON.stringify(entry) + "\n");
  }
}

const logger = {
  trace: (msg, meta) => formatLog("trace", msg, meta),
  debug: (msg, meta) => formatLog("debug", msg, meta),
  info: (msg, meta) => formatLog("info", msg, meta),
  warn: (msg, meta) => formatLog("warn", msg, meta),
  error: (msg, meta) => formatLog("error", msg, meta),
  fatal: (msg, meta) => formatLog("fatal", msg, meta),
};

// ─── Request Logger Middleware ───
export function requestLogger(req, res, next) {
  const requestId = generateRequestId();
  als.run({ requestId }, () => {
    const start = process.hrtime.bigint();
    
    // Capture original end to log response time
    const originalEnd = res.end;
    res.end = function (chunk, encoding) {
      const durationMs = Number(process.hrtime.bigint() - start) / 1e6;
      
      logger.info("HTTP response", {
        method: req.method,
        path: req.originalUrl,
        status: res.statusCode,
        duration: Math.round(durationMs),
        ip: req.ip,
        userAgent: req.headers["user-agent"]?.slice(0, 200),
      });
      
      return originalEnd.call(this, chunk, encoding);
    };
    
    logger.info("HTTP request", {
      method: req.method,
      path: req.originalUrl,
      ip: req.ip,
      userAgent: req.headers["user-agent"]?.slice(0, 200),
    });
    
    next();
  });
}

// ─── Sentry Integration (optional) ───
let sentryClient = null;
if (process.env.SENTRY_DSN) {
  try {
    const { init, ExpressIntegration } = await import("@sentry/node");
    sentryClient = init({
      dsn: process.env.SENTRY_DSN,
      environment: process.env.NODE_ENV || "development",
      tracesSampleRate: parseFloat(process.env.SENTRY_TRACES_SAMPLE_RATE || "0.1"),
      integrations: [new ExpressIntegration()],
    });
    logger.info("Sentry initialized");
  } catch (err) {
    logger.warn("Sentry initialization failed", { error: err.message });
  }
}

export function captureError(err, context = {}) {
  if (sentryClient) {
    sentryClient.captureException(err, { extra: context });
  }
  logger.error(err.message, { stack: err.stack, ...context });
}

export default logger;