// aiStreamPicker.js — test sumber embed paralel (batch 3) via iframe tersembunyi,
// pilih skor tertinggi. Skor = base kualitas − penalti waktu respons.
const TIMEOUT_MS = 6000;
const BATCH = 3;
const EARLY_THRESHOLD = 80;

class AIStreamPicker {
  constructor() {
    this.cache = new Map(); // key: url → { score, ms }
    this.statusCb = null;
  }

  setStatusCallback(fn) {
    this.statusCb = fn;
  }

  #emit(payload) {
    try {
      this.statusCb?.(payload);
    } catch { /* callback UI error — jangan ganggu picking */ }
  }

  clearCache() {
    this.cache.clear();
  }

  /**
   * Test satu URL: resolve saat iframe `load` (embed merespons), reject saat timeout.
   * Catatan: cross-origin iframe tak bisa diverifikasi lebih dalam — load = sinyal terbaik.
   */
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
      // Penalti waktu: 10ms latensi ≈ 0.1 skor, maks penalti 30
      const score = Math.max(0, source.baseScore - Math.min(30, ms / 100));
      this.cache.set(key, { score });
      startedAt.set(key, ms);
      return { ...source, score };
    } catch {
      this.cache.set(key, { score: -1 }); // gagal/timeout
      return { ...source, score: -1 };
    }
  }

  /**
   * @param {Array<{id,name,url,cc,quality,baseScore}>} sources
   * @param {(info:{tested:number,total:number,current?:string})=>void} [onProgress]
   * @returns {Promise<object|null>} source terbaik atau null bila semua gagal
   */
  async pickBestSource(sources, onProgress) {
    const total = sources.length;
    let tested = 0;
    const results = [];
    const latencies = new Map();

    for (let i = 0; i < total; i += BATCH) {
      const batch = sources.slice(i, i + BATCH);
      this.#emit({ state: "testing", message: `Menguji ${Math.min(i + BATCH, total)}/${total} sumber…` });

      const scored = await Promise.all(batch.map((s) => this.#scoreSource(s, latencies)));
      tested += scored.length;
      results.push(...scored);
      onProgress?.({ tested, total, current: scored.map((s) => s.name).join(", ") });

      const bestSoFar = results.reduce((a, b) => (b.score > a.score ? b : a), results[0]);
      if (bestSoFar && bestSoFar.score > EARLY_THRESHOLD) {
        this.#emit({ state: "success", message: `${bestSoFar.name} dipilih (skor ${Math.round(bestSoFar.score)})` });
        return bestSoFar;
      }
    }

    const best = results.filter((r) => r.score >= 0).sort((a, b) => b.score - a.score)[0];
    if (!best) {
      this.#emit({ state: "error", message: "Semua sumber tidak merespons." });
      return null;
    }
    this.#emit({ state: "success", message: `${best.name} dipilih (skor ${Math.round(best.score)})` });
    return best;
  }
}

export default AIStreamPicker;
