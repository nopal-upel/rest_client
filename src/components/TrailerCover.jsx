// src/components/TrailerCover.jsx
// Video trailer YT sebagai "background cover" full-bleed:
// - iframe di-scale LEBIH BESAR dari container di KEDUA arah (cover × 1.35)
//   → kontrol YT (bar bawah, judul atas) yang duduk di tepi iframe terpotong
//   KELUAR area terlihat. `controls=0` embed deprecated — YT tampilkan kontrol
//   saat video diputar, jadi cropping tepi adalah satu-satunya cara andal.
// - Overscan juga menelan bar hitam baked-in trailer (2.39:1 dll)
// - Overlay transparan + pointerEvents none → klik/hover tak pernah masuk
export default function TrailerCover({ src, title, opacity = 1 }) {
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        overflow: "hidden",
        background: "#000",
      }}
      aria-hidden="true"
    >
      <iframe
        src={`${src}&autoplay=1&mute=1&controls=0&loop=1&playlist=${src.match(/embed\/([^?]+)/)?.[1] || ""}&modestbranding=1&disablekb=1&playsinline=1&iv_load_policy=3&rel=0&showinfo=0&fs=0`}
        title={title}
        allow="autoplay; encrypted-media; picture-in-picture"
        style={{
          position: "absolute",
          left: "50%",
          top: "50%",
          transform: "translate(-50%, -50%)",
          aspectRatio: "16 / 9",
          width: "calc(max(100%, 100vh * 16 / 9) * 1.6)",
          height: "calc(max(100%, 100vw * 9 / 16) * 1.6)",
          border: "none",
          pointerEvents: "none",
          opacity,
        }}
      />
      {/* Penghalang interaksi: blokir hover/klik masuk ke iframe YouTube */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          zIndex: 1,
          background: "transparent",
        }}
      />
    </div>
  );
}
