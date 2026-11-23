export default function TrailerCover({ src, title, opacity = 1 }) {
  let videoId = src;
  if (src && src.includes("youtube.com")) {
    videoId = src.match(/embed\/([^?]+)/)?.[1] || src;
  }

  if (!videoId) return null;

  // Parameter yang diperbarui agar lebih kompatibel dengan kebijakan embed YouTube
  const embedUrl = `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&mute=1&controls=0&loop=1&playlist=${videoId}&autoplay=1&mute=1&enablejsapi=1&origin=${window.location.origin}&modestbranding=1&playsinline=1&rel=0&iv_load_policy=3`;

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        overflow: "hidden",
        background: "#000",
        zIndex: 0,
      }}
      aria-hidden="true"
    >
      <iframe
        src={embedUrl}
        title={title || "Trailer"}
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        style={{
          position: "absolute",
          left: "50%",
          top: "50%",
          transform: "translate(-50%, -50%)",
          aspectRatio: "16 / 9",
          width: "100vw",
          height: "56.25vw",
          minHeight: "100vh",
          minWidth: "177.77vh",
          border: "none",
          pointerEvents: "none",
          opacity,
        }}
      />
      {/* Overlay transparan agar klik tetap berfungsi normal di tombol atasnya */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          zIndex: 2,
          background: "transparent",
        }}
      />
    </div>
  );
}