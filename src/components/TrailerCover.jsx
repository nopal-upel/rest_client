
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
      {}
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
