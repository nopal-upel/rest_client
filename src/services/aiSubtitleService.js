// aiSubtitleService.js — subtitle SRT/VTT untuk player iframe (tanpa akses video element).
// Waktu video di-estimasi via updateTime() dari luar (setInterval di komponen).
const LANGS = [
  { code: "id", name: "Indonesia", flag: "🇮🇩" },
  { code: "en", name: "English", flag: "🇬🇧" },
  { code: "zh", name: "中文", flag: "🇨🇳" },
  { code: "ja", name: "日本語", flag: "🇯🇵" },
  { code: "ko", name: "한국어", flag: "🇰🇷" },
  { code: "es", name: "Español", flag: "🇪🇸" },
  { code: "fr", name: "Français", flag: "🇫🇷" },
  { code: "de", name: "Deutsch", flag: "🇩🇪" },
  { code: "pt", name: "Português", flag: "🇵🇹" },
  { code: "ar", name: "العربية", flag: "🇸🇦" },
];

function tsToSeconds(ts) {
  // HH:MM:SS,mmm (SRT) atau HH:MM:SS.mmm / MM:SS.mmm (VTT)
  const m = ts.trim().match(/^(?:(\d+):)?(\d{1,2}):(\d{1,2})[.,](\d{1,3})$/);
  if (!m) return NaN;
  const [, h, min, s, ms] = m;
  return (+h || 0) * 3600 + +min * 60 + +s + +(ms || "0").padEnd(3, "0") / 1000;
}

export function parseSRT(text) {
  const cues = [];
  for (const block of text.replace(/\r/g, "").split(/\n\s*\n/)) {
    const lines = block.split("\n").filter((l) => l.trim());
    const idx = lines.findIndex((l) => l.includes("-->"));
    if (idx === -1) continue;
    const [startRaw, endRaw] = lines[idx].split("-->");
    const start = tsToSeconds(startRaw);
    const end = tsToSeconds(endRaw?.split(/\s+/).find((t) => /[:.,]/.test(t)) ?? "");
    if (isNaN(start) || isNaN(end)) continue;
    cues.push({ start, end, text: lines.slice(idx + 1).join("\n").replace(/<[^>]+>/g, "") });
  }
  return cues;
}

export function parseVTT(text) {
  return parseSRT(text); // parser sama — regex waktu sudah terima `.` dan `,`
}

class AISubtitleService {
  constructor() {
    this.cues = [];
    this.offset = 0;
    this.onCueChange = null;
    this.lastCue = null;
  }

  /**
   * Ambil subtitle dari OpenSubtitles; fallback null bila gagal/tak ada key.
   * @returns {Promise<{cues:number, lang:string}|null>}
   */
  async loadSubtitles(tmdbId, lang = "id", mediaType = "movie", options = {}) {
    this.reset();
    const key = import.meta.env.VITE_OPENSUBTITLES_API_KEY;
    if (!key) {
      this.#status("gagal", "API key OpenSubtitles belum diset");
      return null;
    }
    try {
      this.#status("memuat", `Mencari subtitle ${lang}…`);
      const search = new URLSearchParams({
        tmdb_id: String(tmdbId),
        languages: lang,
        type: mediaType,
        ...(mediaType === "tv" ? { season: String(options.season ?? 1), episode: String(options.episode ?? 1) } : {}),
      });
      const r = await fetch(`https://api.opensubtitles.com/api/v1/subtitles?${search}`, {
        headers: { "Api-Key": key, "User-Agent": "PlixPlayer" },
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = await r.json();
      const file = j.data?.[0]?.files?.find((f) => f.file_id);
      if (!file) throw new Error("subtitle tidak ditemukan");
      const dl = await fetch("https://api.opensubtitles.com/api/v1/download", {
        method: "POST",
        headers: { "Api-Key": key, "User-Agent": "PlixPlayer", "Content-Type": "application/json" },
        body: JSON.stringify({ file_id: file.file_id, sub_format: "srt" }),
      });
      if (!dl.ok) throw new Error(`download HTTP ${dl.status}`);
      const blob = await dl.blob();
      const text = await blob.text();
      const cues = /\.vtt$/i.test(file.file_name || "") ? parseVTT(text) : parseSRT(text);
      this.cues = cues;
      this.lang = lang;
      this.#status("berhasil", `${cues.length} cue dimuat (${lang})`);
      return { cues: cues.length, lang };
    } catch (e) {
      this.#status("gagal", e.message);
      return null;
    }
  }

  async loadSubtitleFromUrl(url) {
    this.reset();
    try {
      this.#status("memuat", "Mengunduh subtitle…");
      const r = await fetch(url);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const text = await r.text();
      const cues = /\.vtt(\?|$)/i.test(url) ? parseVTT(text) : parseSRT(text);
      if (!cues.length) throw new Error("format tidak dikenali");
      this.cues = cues;
      this.lang = "custom";
      this.#status("berhasil", `${cues.length} cue dimuat dari URL`);
      return { cues: cues.length };
    } catch (e) {
      this.#status("gagal", e.message);
      return null;
    }
  }

  loadSubtitleFromFile(file) {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onerror = () => {
        this.#status("gagal", "gagal membaca file");
        resolve(null);
      };
      reader.onload = () => {
        const text = String(reader.result);
        const cues = /^WEBVTT/m.test(text) ? parseVTT(text) : parseSRT(text);
        if (!cues.length) {
          this.#status("gagal", "format .srt/.vtt tidak dikenali");
          resolve(null);
          return;
        }
        this.reset();
        this.cues = cues;
        this.lang = "custom";
        this.#status("berhasil", `${cues.length} cue dimuat dari file`);
        resolve({ cues: cues.length });
      };
      reader.readAsText(file);
    });
  }

  /** Dipanggil tiap tick (~250ms) dengan estimasi waktu video. */
  updateTime(currentTimeSeconds) {
    if (!this.cues.length) return;
    const t = currentTimeSeconds + this.offset;
    const cue = this.cues.find((c) => t >= c.start && t <= c.end) || null;
    if (cue !== this.lastCue) {
      this.lastCue = cue;
      this.onCueChange?.(cue);
    }
  }

  /** + = subtitle lebih lambat, − = lebih cepat */
  setSyncOffset(seconds) {
    this.offset = seconds;
    this.lastCue = undefined; // paksa re-evaluasi pada tick berikutnya
  }

  get syncOffset() {
    return this.offset;
  }

  reset() {
    this.cues = [];
    this.offset = 0;
    this.lastCue = null;
    this.lang = undefined;
    this.onCueChange?.(null);
  }

  #status(state, message) {
    this.state = state;
    this.message = message;
    this.onStatusChange?.({ state, message });
  }

  setStatusCallback(fn) {
    this.onStatusChange = fn;
  }
}

export { LANGS };
export default AISubtitleService;
