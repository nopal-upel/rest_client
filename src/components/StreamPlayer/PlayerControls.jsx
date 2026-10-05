
const iconStyle = { display: "block" };
const IconPlay = () => (
  <svg viewBox="0 0 24 24" width="24" height="24" style={iconStyle} fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
);
const IconPause = () => (
  <svg viewBox="0 0 24 24" width="24" height="24" style={iconStyle} fill="currentColor"><path d="M6 5h4v14H6zm8 0h4v14h-4z" /></svg>
);
const IconSkipBack = () => (
  <svg viewBox="0 0 36 24" width="30" height="20" style={iconStyle} fill="currentColor">
    <path d="M15 5v14l-8-7 8-7zm11 0v14l-8-7 8-7z" />
    <text x="26" y="17" fontSize="7.5" fontWeight="800" textAnchor="middle" fill="currentColor">10</text>
  </svg>
);
const IconSkipFwd = () => (
  <svg viewBox="0 0 36 24" width="30" height="20" style={iconStyle} fill="currentColor">
    <path d="M10 5v14l8-7-8-7zm11 0v14l8-7-8-7z" />
    <text x="21" y="17" fontSize="7.5" fontWeight="800" textAnchor="middle" fill="currentColor">10</text>
  </svg>
);
const IconVol = ({ muted, vol }) => (
  <svg viewBox="0 0 24 24" width="23" height="23" style={iconStyle} fill="currentColor">
    <path d="M3 9v6h4l5 5V4L7 9H3z" />
    {muted || vol === 0 ? (
      <path d="M16.5 8.5l6 7M22.5 8.5l-6 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none" />
    ) : vol < 0.5 ? (
      <path d="M16 9.8a2.8 2.8 0 0 1 0 4.4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none" />
    ) : (
      <path d="M15.5 8.2a5.4 5.4 0 0 1 0 7.6M18.5 5.6a9 9 0 0 1 0 12.8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none" />
    )}
  </svg>
);
const IconFs = ({ off }) => (
  <svg viewBox="0 0 24 24" width="22" height="22" style={iconStyle} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    {off ? (
      <path d="M9 9V4H4M15 9V4h5M9 15v5H4M15 15v5h5" />
    ) : (
      <path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5" />
    )}
  </svg>
);
const IconMinus = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" style={iconStyle} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M5 12h14" /></svg>
);
const IconPlus = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" style={iconStyle} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
);
const IconReset = () => (
  <svg viewBox="0 0 24 24" width="17" height="17" style={iconStyle} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 12a9 9 0 1 0 2.6-6.4L3 8" /><path d="M3 3v5h5" />
  </svg>
);
const IconCC = ({ off }) => (
  <svg viewBox="0 0 24 24" width="22" height="22" style={iconStyle} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="2.5" y="5" width="19" height="14" rx="3" />
    <path d="M9.2 10.2a2.2 2.2 0 1 0 0 3.6M14.6 10.2a2.2 2.2 0 1 0 0 3.6" />
    {off && <path d="M4 4l16 16" strokeWidth="2.5" />}
  </svg>
);
const IconUpload = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" style={iconStyle} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 16V4M7 9l5-5 5 5" /><path d="M4 20h16" />
  </svg>
);

const ctlBtn = {
  background: "none",
  border: "none",
  color: "#fff",
  cursor: "pointer",
  padding: "3px 4px",
  lineHeight: 0,
  display: "flex",
  alignItems: "center",
  borderRadius: "6px",
};
const qItem = {
  fontSize: "0.75rem",
  fontWeight: 700,
  textAlign: "left",
  padding: "6px 10px",
  borderRadius: "6px",
  border: "none",
  cursor: "pointer",
  background: "transparent",
};

export default function PlayerControls({
  playing, cur, dur, muted, vol, ctl, fmt,
  onTogglePlay, onSkip, onSeek, onToggleMute, onVolume,
  sourceTag, levels, quality, activeLabel, qOpen, onToggleQ, onAutoLevel, onSelectLevel,
  subsOn, onToggleSubs, onSubFile,
  subLabel, subOffset, onNudge, onResetOffset,
  isPip, onTogglePip, isFs, onToggleFullscreen,
  isEmbedMode,
}) {
  return (
    <div
      onClick={(e) => e.stopPropagation()}
      onMouseMove={(e) => e.stopPropagation()}
      style={{
        position: "absolute",
        left: 0, right: 0, bottom: 0,
        zIndex: 4,
        padding: "28px 14px calc(10px + env(safe-area-inset-bottom, 0px))",
        background: "linear-gradient(transparent, rgba(0,0,0,0.9))",
        opacity: ctl ? 1 : 0,
        pointerEvents: ctl ? "auto" : "none",
        transition: "opacity 0.25s",
      }}
    >
      {}
      <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
        <input
          type="range"
          min={0}
          max={dur || 0}
          step={0.1}
          value={cur}
          onChange={(e) => onSeek(+e.target.value)}
          aria-label="Seek"
          style={{ flex: 1, cursor: "pointer", accentColor: "#fff", height: "4px" }}
        />
        <span style={{ color: "#fff", fontSize: "0.72rem", fontVariantNumeric: "tabular-nums", minWidth: "84px", textAlign: "right" }}>
          {fmt(cur)} / {fmt(dur)}
        </span>
      </div>

      {}
      <div style={{ display: "flex", alignItems: "center", gap: "1px", marginTop: "2px" }}>
        <button onClick={onTogglePlay} aria-label={playing ? "Pause" : "Play"} style={ctlBtn}>
          {playing ? <IconPause /> : <IconPlay />}
        </button>
        <button onClick={() => onSkip(-10)} aria-label="Mundur 10 detik" style={ctlBtn}><IconSkipBack /></button>
        <button onClick={() => onSkip(10)} aria-label="Maju 10 detik" style={ctlBtn}><IconSkipFwd /></button>
        <button onClick={onToggleMute} aria-label={muted ? "Unmute" : "Mute"} style={ctlBtn}><IconVol muted={muted} vol={vol} /></button>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={muted ? 0 : vol}
          onChange={(e) => onVolume(+e.target.value)}
          aria-label="Volume"
          style={{ width: "60px", cursor: "pointer", accentColor: "#fff", height: "4px" }}
        />

        <div style={{ flex: 1 }} />

        {}
        {sourceTag && (
          <span
            style={{
              fontSize: "0.68rem",
              fontWeight: 700,
              color: "#fff",
              background: "rgba(255,255,255,0.08)",
              border: "1px solid rgba(255,255,255,0.25)",
              padding: "3px 8px",
              borderRadius: "999px",
            }}
          >
            {sourceTag.label}
          </span>
        )}
        {isEmbedMode && (
          <span
            style={{
              fontSize: "0.62rem",
              fontWeight: 700,
              color: "#e8b84b",
              background: "rgba(232,184,75,0.15)",
              border: "1px solid rgba(232,184,75,0.3)",
              padding: "3px 8px",
              borderRadius: "999px",
              letterSpacing: "0.03em",
            }}
            title="Mode embed iframe - kualitas ditentukan oleh provider"
          >
            EMBED
          </span>
        )}
        {levels.length > 1 && (
          <div style={{ position: "relative" }}>
            <button
              onClick={(e) => { e.stopPropagation(); onToggleQ(); }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " " || e.key === "ArrowDown") {
                  e.preventDefault();
                  onToggleQ();
                } else if (e.key === "Escape") {
                  e.stopPropagation();
                  onToggleQ();
                }
              }}
              style={{
                fontSize: "0.72rem",
                fontWeight: 700,
                color: "#fff",
                background: "rgba(232,184,75,0.15)",
                border: "1px solid rgba(232,184,75,0.35)",
                borderRadius: "999px",
                padding: "4px 12px",
                cursor: "pointer",
                transition: "all 0.2s ease",
              }}
              onMouseEnter={(e) => {
                e.target.style.background = "rgba(232,184,75,0.25)";
                e.target.style.borderColor = "#e8b84b";
              }}
              onMouseLeave={(e) => {
                e.target.style.background = "rgba(232,184,75,0.15)";
                e.target.style.borderColor = "rgba(232,184,75,0.35)";
              }}
            >
              {activeLabel} ▾
            </button>
            {qOpen && (
              <div
                style={{
                  position: "absolute",
                  bottom: "calc(100% + 8px)",
                  right: 0,
                  background: "rgba(10,12,20,0.98)",
                  border: "1px solid rgba(232,184,75,0.3)",
                  borderRadius: "12px",
                  padding: "8px",
                  minWidth: "160px",
                  display: "flex",
                  flexDirection: "column",
                  gap: "3px",
                  boxShadow: "0 8px 32px rgba(0,0,0,0.4), 0 0 0 1px rgba(232,184,75,0.1)",
                  backdropFilter: "blur(12px)",
                  WebkitBackdropFilter: "blur(12px)",
                  zIndex: 10,
                }}
                role="menu"
              >
                <button
                  onClick={(e) => { e.stopPropagation(); onAutoLevel(); }}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") { e.stopPropagation(); onToggleQ(); }
                    else if (e.key === "ArrowDown") { e.preventDefault(); e.target.nextElementSibling?.focus(); }
                  }}
                  style={{
                    ...qItem,
                    color: quality === "auto" ? "#e8b84b" : "rgba(255,255,255,0.85)",
                    background: quality === "auto" ? "rgba(232,184,75,0.15)" : "transparent",
                    fontWeight: quality === "auto" ? 700 : 600,
                    borderRadius: "8px",
                    padding: "8px 12px",
                  }}
                  tabIndex={0}
                  role="menuitem"
                >
                  <span style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <span style={{ fontSize: "0.7rem", fontWeight: 700 }}>Auto</span>
                    {quality === "auto" && (
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#e8b84b" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    )}
                  </span>
                </button>
                {[2160, 1440, 1080, 720, 480, 360, 240, 144].map((t, idx) => {
                  const hit = levels.find((l) => l.h >= t);
                  const isActive = quality === t + "p";
                  return (
                    <button
                      key={t}
                      disabled={!hit}
                      onClick={(e) => { e.stopPropagation(); if (hit) onSelectLevel(t); }}
                      onKeyDown={(e) => {
                        if (e.key === "Escape") { e.stopPropagation(); onToggleQ(); }
                        else if (e.key === "ArrowDown") { e.preventDefault(); e.target.nextElementSibling?.focus(); }
                        else if (e.key === "ArrowUp") { e.preventDefault(); e.target.previousElementSibling?.focus(); }
                      }}
                      style={{
                        ...qItem,
                        color: !hit ? "#475569" : isActive ? "#e8b84b" : "rgba(255,255,255,0.85)",
                        background: isActive ? "rgba(232,184,75,0.15)" : "transparent",
                        fontWeight: isActive ? 700 : 600,
                        borderRadius: "8px",
                        padding: "8px 12px",
                        cursor: hit ? "pointer" : "not-allowed",
                        transition: "all 0.15s ease",
                      }}
                      onMouseEnter={(e) => {
                        if (hit && !isActive) {
                          e.target.style.background = "rgba(232,184,75,0.1)";
                        }
                      }}
                      onMouseLeave={(e) => {
                        if (hit && !isActive) {
                          e.target.style.background = "transparent";
                        }
                      }}
                      tabIndex={0}
                      role="menuitem"
                    >
                      <span style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                        <span style={{ fontSize: "0.7rem", fontWeight: 600 }}>{t}p</span>
                        {isActive && (
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#e8b84b" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {}
        <button
          onClick={(e) => { e.stopPropagation(); onToggleSubs(); }}
          aria-label={subsOn ? "Nonaktifkan subtitle" : "Aktifkan subtitle"}
          title={subsOn ? "Nonaktifkan subtitle" : "Aktifkan subtitle"}
          style={{ ...ctlBtn, color: subsOn ? "#fff" : "rgba(255,255,255,0.4)" }}
        >
          <IconCC off={!subsOn} />
        </button>
        <label
          title="Pasang subtitle (.srt)"
          style={{ ...ctlBtn, cursor: "pointer", color: "#fff" }}
        >
          <IconUpload />
          <input
            type="file"
            accept=".srt,.vtt,text/plain"
            onChange={onSubFile}
            style={{ display: "none" }}
          />
        </label>

        {subLabel && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0px",
              background: "rgba(255,255,255,0.08)",
              border: "1px solid rgba(255,255,255,0.18)",
              borderRadius: "999px",
              padding: "2px 4px",
              boxShadow: subOffset !== 0
                ? "0 0 10px rgba(255,255,255,0.15)"
                : "none",
              transition: "box-shadow 0.3s ease, border-color 0.3s ease",
            }}
          >
            <span
              style={{
                fontSize: "0.58rem",
                color: "rgba(255,255,255,0.85)",
                padding: "0 6px",
                maxWidth: "90px",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                letterSpacing: "0.02em",
                opacity: 0.9,
              }}
            >
              {subLabel}
            </span>
            <div style={{ width: "1px", height: "14px", background: "rgba(255,255,255,0.25)" }} />
            <button
              onClick={(e) => { e.stopPropagation(); onNudge(-1); }}
              title="Subtitle mundur 1 detik"
              aria-label="Subtitle mundur 1 detik"
              style={{ ...ctlBtn, padding: "3px 5px", borderRadius: "50%", transition: "background 0.2s" }}
              onMouseEnter={(e) => e.currentTarget.style.background = "rgba(255,255,255,0.15)"}
              onMouseLeave={(e) => e.currentTarget.style.background = "none"}
            >
              <IconMinus />
            </button>
            <span
              style={{
                color: subOffset !== 0 ? "#fff" : "rgba(255,255,255,0.45)",
                fontSize: "0.72rem",
                fontWeight: 700,
                fontVariantNumeric: "tabular-nums",
                minWidth: "40px",
                textAlign: "center",
                letterSpacing: "0.03em",
                transition: "color 0.25s",
              }}
            >
              {subOffset > 0 ? `+${subOffset.toFixed(1)}` : subOffset.toFixed(1)}s
            </span>
            <button
              onClick={(e) => { e.stopPropagation(); onNudge(1); }}
              title="Subtitle maju 1 detik"
              aria-label="Subtitle maju 1 detik"
              style={{ ...ctlBtn, padding: "3px 5px", borderRadius: "50%", transition: "background 0.2s" }}
              onMouseEnter={(e) => e.currentTarget.style.background = "rgba(255,255,255,0.15)"}
              onMouseLeave={(e) => e.currentTarget.style.background = "none"}
            >
              <IconPlus />
            </button>
            {subOffset !== 0 && (
              <>
                <div style={{ width: "1px", height: "14px", background: "rgba(255,255,255,0.25)" }} />
                <button
                  onClick={(e) => { e.stopPropagation(); onResetOffset(); }}
                  title="Reset sinkronisasi subtitle"
                  aria-label="Reset sinkronisasi subtitle"
                  style={{ ...ctlBtn, padding: "3px 5px", borderRadius: "50%", transition: "background 0.2s" }}
                  onMouseEnter={(e) => e.currentTarget.style.background = "rgba(255,255,255,0.15)"}
                  onMouseLeave={(e) => e.currentTarget.style.background = "none"}
                >
                  <IconReset />
                </button>
              </>
            )}
          </div>
        )}

        <button onClick={onTogglePip} aria-label={isPip ? "Keluar Picture-in-Picture" : "Picture-in-Picture"} title={isPip ? "Keluar PiP" : "Picture-in-Picture"} style={ctlBtn}>
          <svg viewBox="0 0 24 24" width="20" height="20" style={iconStyle} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="2" y="4" width="20" height="14" rx="2" />
            <rect x="11" y="12" width="8" height="5" rx="1" />
            {isPip && <path d="M2 4h20v14H2z" opacity="0.3" />}
          </svg>
        </button>
        <button onClick={onToggleFullscreen} aria-label={isFs ? "Keluar layar penuh" : "Layar penuh"} style={ctlBtn}>
          <IconFs off={isFs} />
        </button>
      </div>
    </div>
  );
}
