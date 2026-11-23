
const TIMEOUT_MS = 4000;
const BATCH = 6;

class AIStreamPicker {
  constructor() {
    this.cache = new Map();
    this.statusCb = null;
  }

  setStatusCallback(fn) {
    this.statusCb = fn;
  }

  #emit(payload) {
    try {
      this.statusCb?.(payload);
    } catch { }
  }

  clearCache() {
    this.cache.clear();
  }
  #testSource(url) {
    return new Promise((resolve, reject) => {
      const frame = document.createElement("iframe");
      frame.style.cssText =
        "position:absolute;opacity:0;width:1px;height:1px;left:-9999px;top:-9999px;border:0;";
      frame.setAttribute("aria-hidden", "true");
      frame.tabIndex = -1;
      let done = false;
      const cleanup = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        frame.remove();
      };
      const timer = setTimeout(() => {
        cleanup();
        reject(new Error("timeout"));
      }, TIMEOUT_MS);
      frame.onload = () => {
        cleanup();
        resolve(true);
      };
      frame.onerror = () => {
        cleanup();
        reject(new Error("error"));
      };
      frame.src = url;
      document.body.appendChild(frame);
    });
  }

  async #scoreSource(source, startedAt) {
    const key = source.url;
    const cached = this.cache.get(key);
    if (cached) return { ...source, score: cached.score };

    const t0 = performance.now();
    try {
      await this.#testSource(key);
      const ms = performance.now() - t0;
      const score = Math.max(0, source.baseScore - Math.min(30, ms / 100));
      this.cache.set(key, { score });
      startedAt.set(key, ms);
      return { ...source, score };
    } catch {
      this.cache.set(key, { score: -1 }); 
      return { ...source, score: -1 };
    }
  }
  async pickBestSource(sources, onProgress) {
    const total = sources.length;
    let tested = 0;
    const results = [];
    const latencies = new Map();
    let bestSoFar = null;

    for (let i = 0; i < total; i += BATCH) {
      const batch = sources.slice(i, i + BATCH);
      this.#emit({ state: "testing", message: `Mencari sumber terbaik…` });

      const scored = await Promise.all(batch.map((s) => this.#scoreSource(s, latencies)));
      tested += scored.length;
      results.push(...scored);
      onProgress?.({ tested, total, current: scored.map((s) => s.name).join(", ") });

      const batchValid = scored.filter((r) => r.score >= 0).sort((a, b) => b.score - a.score);
      if (batchValid.length > 0) {
        if (!bestSoFar || batchValid[0].score > bestSoFar.score) {
          bestSoFar = batchValid[0];
        }
        if (bestSoFar.score >= 90) break;
      }
    }

    const valid = results.filter((r) => r.score >= 0).sort((a, b) => b.score - a.score);
    const best = bestSoFar || valid[0];
    if (!best) {
      this.#emit({ state: "error", message: "Semua sumber tidak merespons." });
      return null;
    }
    this.#emit({ state: "success", message: `${best.name} dipilih (skor ${Math.round(best.score)})` });
    return { best, all: valid };
  }
}

export default AIStreamPicker;
