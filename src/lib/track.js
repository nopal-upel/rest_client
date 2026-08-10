// src/lib/track.js — Analytics ringan: kirim event ke /api/events (fire-and-forget).
let queue = [];
let flushing = false;

function flush() {
  if (flushing || !queue.length) return;
  flushing = true;
  const batch = queue.splice(0, 20);
  fetch("/api/events", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type: "batch", meta: { events: batch } }),
    keepalive: true,
  })
    .catch(() => { /* offline → buang, jangan retry spam */ })
    .finally(() => {
      flushing = false;
      if (queue.length) flush();
    });
}

export function track(type, meta = {}) {
  try {
    queue.push({ type, meta, t: Date.now() });
    if (queue.length >= 5) flush();
  } catch { /* ignore */ }
}

// Flush sisa event saat tab ditutup
if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => {
    if (queue.length) {
      navigator.sendBeacon?.("/api/events", new Blob(
        [JSON.stringify({ type: "batch", meta: { events: queue } })],
        { type: "application/json" }
      ));
      queue = [];
    }
  });
}