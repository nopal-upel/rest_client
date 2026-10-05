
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
    .catch(() => { })
    .finally(() => {
      flushing = false;
      if (queue.length) flush();
    });
}

export function track(type, meta = {}) {
  try {
    queue.push({ type, meta, t: Date.now() });
    if (queue.length >= 5) flush();
  } catch { }
}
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