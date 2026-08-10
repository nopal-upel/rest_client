// SubtitleOverlay.jsx — stateless renderer for active subtitle cues
// Netflix style: white text, heavy text-shadow (no box), soft fade.
export default function SubtitleOverlay({ cues, bottom }) {
  if (!cues.length) return null;
  return (
    <div
      style={{
        position: "absolute",
        bottom: `${bottom}px`,
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: 5,
        textAlign: "center",
        pointerEvents: "none",
        transition: "bottom 0.25s ease",
        maxWidth: "92%",
        width: "max-content",
      }}
    >
      {cues.map((cue, ci) => (
        <div
          key={ci}
          style={{
            marginBottom: ci < cues.length - 1 ? "4px" : 0,
            animation: "sp-sub-fade 0.18s ease-out",
          }}
        >
          {cue.text.map((line, li) => (
            <div
              key={li}
              style={{
                display: "block",
                color: "#ffffff",
                fontSize: "clamp(1rem, 2.6vw, 1.5rem)",
                fontWeight: 700,
                lineHeight: 1.45,
                padding: "0 4px",
                textShadow:
                  "0 1px 2px rgba(0,0,0,0.9), 0 2px 6px rgba(0,0,0,0.85), 0 0 12px rgba(0,0,0,0.6)",
                letterSpacing: "0.015em",
                whiteSpace: "pre-wrap",
                wordBreak: "break-word",
                marginBottom: li < cue.text.length - 1 ? "4px" : 0,
              }}
            >
              {line}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
