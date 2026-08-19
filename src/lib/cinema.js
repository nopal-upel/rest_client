// src/lib/cinema.js — Lenis + GSAP ScrollTrigger + scroll-reveal observer.
// Semua lib di-global (CDN index.html). Scan idempotent + MutationObserver
// untuk konten async (fetch/infinite scroll). Tidak menyentuh routing/API/data.
const gsap = window.gsap;
const ScrollTrigger = window.ScrollTrigger;

let lenis = null;
let scanTimer = null;
let mo = null;
let visHandler = null;

function prefersReduced() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// ── Hero title split reveal ─────────────────────
function scanHeroSplit() {
  document.querySelectorAll("[data-hero-split]").forEach((el) => {
    if (el.dataset.splitDone) return;
    el.dataset.splitDone = "1";
    const words = el.textContent.trim().split(/\s+/);
    if (words.length < 2) return;
    el.setAttribute("aria-label", el.textContent.trim());
    el.innerHTML = words
      .map(
        (w) =>
          `<span style="display:inline-block;overflow:hidden;vertical-align:top;margin-right:0.28em">` +
          `<span class="hero-word">${w}</span></span>`
      )
      .join("");
    gsap.fromTo(
      el.querySelectorAll(".hero-word"),
      { yPercent: 110, opacity: 0, rotateX: 40 },
      {
        yPercent: 0, opacity: 1, rotateX: 0,
        duration: 1.05, stagger: 0.09, ease: "power4.out", delay: 0.25,
      }
    );
  });
}

// ── Section heading reveal ──────────────────────
function scanHeadings() {
  document.querySelectorAll("[data-cinema-heading]").forEach((el) => {
    if (el.dataset.scanDone) return;
    el.dataset.scanDone = "1";
    gsap.fromTo(
      el,
      { opacity: 0, y: 44 },
      {
        opacity: 1, y: 0,
        duration: 0.85, ease: "power3.out",
        scrollTrigger: { trigger: el, start: "top 88%", once: true },
      }
    );
    const sub = el.nextElementSibling;
    if (sub && sub.hasAttribute("data-cinema-sub")) {
      gsap.fromTo(
        sub,
        { opacity: 0, y: 16 },
        {
          opacity: 1, y: 0,
          duration: 0.6, delay: 0.2, ease: "power2.out",
          scrollTrigger: { trigger: el, start: "top 88%", once: true },
        }
      );
    }
  });
}

// ── Card stagger / fade-in ──────────────────────
function scanCards() {
  document.querySelectorAll("[data-cinema-stagger]").forEach((el) => {
    if (el.dataset.scanDone) return;
    el.dataset.scanDone = "1";
    const cards = el.querySelectorAll("[data-cinema-card]");
    if (!cards.length) return;
    gsap.fromTo(
      cards,
      { opacity: 0, y: 42, scale: 0.96 },
      {
        opacity: 1, y: 0, scale: 1,
        duration: 0.6, ease: "power3.out", stagger: 0.07,
        scrollTrigger: { trigger: el, start: "top 85%", once: true },
      }
    );
  });
  // Card standalone (grid halaman, tanpa container stagger)
  document.querySelectorAll("[data-cinema-card]").forEach((card) => {
    if (card.closest("[data-cinema-stagger]")) return;
    if (card.dataset.scanDone) return;
    card.dataset.scanDone = "1";
    gsap.fromTo(
      card,
      { opacity: 0, y: 24 },
      {
        opacity: 1, y: 0,
        duration: 0.55, ease: "power3.out",
        scrollTrigger: { trigger: card, start: "top 90%", once: true },
      }
    );
  });
}

function scanAll() {
  if (!gsap || !ScrollTrigger) return;
  scanHeroSplit();
  scanHeadings();
  scanCards();
}

export function initCinema() {
  if (prefersReduced()) return;
  if (!window.gsap || !window.ScrollTrigger) return;

  // ── Lenis smooth scroll ──────────────────────
  if (window.Lenis && !lenis) {
    lenis = new window.Lenis({ duration: 1.15, smoothWheel: true });
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add((time) => lenis.raf(time * 1000));
    gsap.ticker.lagSmoothing(0);
  }

  // ── ScrollTrigger + Lenis ────────────────────
  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.config({ ignoreMobileResize: true });

  scanAll();
  window.addEventListener("load", scanAll);
  document.addEventListener("cinema:refresh", scanAll);

  // Mutasi DOM (fetch async, infinite scroll, route) → rescan debounce
  if (!mo) {
    mo = new MutationObserver(() => {
      clearTimeout(scanTimer);
      scanTimer = setTimeout(scanAll, 120);
    });
    mo.observe(document.body, { childList: true, subtree: true });
  }

  const refresh = () => ScrollTrigger.refresh();
  window.addEventListener("load", refresh);

  // ── Tab hidden → 0% CPU: pause GSAP global timeline + Lenis RAF + CSS animations ──
  if (!visHandler) {
    visHandler = () => {
      if (document.hidden) {
        document.body.setAttribute("data-tab-hidden", "");
        if (gsap) gsap.globalTimeline.pause();
        if (lenis) lenis.stop();
      } else {
        document.body.removeAttribute("data-tab-hidden");
        if (gsap) gsap.globalTimeline.resume();
        if (lenis) lenis.start();
        ScrollTrigger.refresh();
      }
    };
    document.addEventListener("visibilitychange", visHandler);
  }
}

export function destroyCinema() {
  if (visHandler) { document.removeEventListener("visibilitychange", visHandler); visHandler = null; }
  if (lenis) { lenis.destroy(); lenis = null; }
  if (mo) { mo.disconnect(); mo = null; }
  if (window.ScrollTrigger) window.ScrollTrigger.killAll();
}

export function refreshCinema() {
  if (lenis) lenis.resize();
  if (window.ScrollTrigger) window.ScrollTrigger.refresh();
}
