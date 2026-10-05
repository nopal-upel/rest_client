
import { useRef, useState, useEffect } from "react";
import { Check } from "@phosphor-icons/react";
import useVideoStream from "./useVideoStream";
import useSubtitles from "./useSubtitles";
import PlayerControls from "./PlayerControls";
import SubtitleOverlay from "./SubtitleOverlay";
import usePlayerKeyboard from "../../hooks/usePlayerKeyboard";

export default function StreamPlayer({ movieId, imdbId, title, year, type = "movie", season, episode, onError, posterPath }) {
  const subsRef = useRef(null);
  const [reported, setReported] = useState(false);
  const embedIframeRef = useRef(null);

  const video = useVideoStream({ movieId, imdbId, title, year, type, season, episode, onError, subsRef, posterPath, embedIframeRef });
  const subs = useSubtitles({
    videoRef: video.videoRef,
    mImdb: imdbId,
    mTmdb: movieId,
    title,
    year,
    season,
    episode,
    sourceTagRef: video.sourceTagRef,
    setMsg: video.setMsg,
    subsRef,
  });
  usePlayerKeyboard({
    videoRef: video.videoRef,
    playing,
    onTogglePlay: video.togglePlay,
    onSeek: video.seekTo,
    onToggleMute: video.toggleMute,
    onVolume: video.setVolume,
    onToggleFullscreen: handleFullscreen,
    muted,
    vol,
    enabled: status === "ready",
  });

  const { status, setStatus, msg, setMsg, sourceTag, levels, quality, qOpen, setQOpen, isBuffering, setIsBuffering } = video;
  const { ctl, playing, cur, dur, muted, vol, isFs, isPip } = video;
  const handleFullscreen = () => {
    if (video.isEmbedMode && embedIframeRef.current) {
      embedIframeRef.current.requestFullscreen().catch(() => {});
    } else {
      video.toggleFullscreen();
    }
  };

  return (
    <div
      ref={video.fsRef}
      style={{ position: "relative", width: "100%", height: "100%", background: "#000" }}
      onMouseMove={video.showCtl}
      onClick={() => { video.showCtl(); }}
    >
      {}
      {!video.isEmbedMode && (
        <video
          ref={video.videoRef}
          playsInline
          onClick={(e) => { e.stopPropagation(); video.togglePlay(); }}
          onDoubleClick={(e) => { e.stopPropagation(); video.toggleFullscreen(); }}
          style={{ width: "100%", height: "100%", objectFit: "contain", background: "#000", cursor: ctl ? "auto" : "none" }}
        />
      )}

      {}
      {video.isEmbedMode && (
        <iframe
          ref={embedIframeRef}
          src={video.currentEmbedUrl}
          style={{ width: "100%", height: "100%", border: "none", background: "#000" }}
          allow="autoplay; fullscreen; picture-in-picture; encrypted-media; clipboard-write"
          referrerPolicy="no-referrer-when-downgrade"
          title={title}
          onLoad={() => {
            video.setIsBuffering(false);
            video.setStatus("ready");
            setMsg("Siap diputar");
          }}
          onError={() => {
            video.setIsBuffering(false);
            video.setStatus("error");
            setMsg("Gagal memuat embed. Mencoba sumber lain...");
          }}
        />
      )}

      {}
      {status !== "ready" && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            zIndex: 2,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: "16px",
            background: "radial-gradient(circle, rgba(232,184,75,0.08), rgba(0,0,0,0.92))",
          }}
        >
          {status === "error" ? (
            <>
              <p style={{ color: "#f87171", fontSize: "0.95rem", maxWidth: "420px", textAlign: "center" }}>{msg}</p>
              <button
                onClick={async () => {
                  try {
                    await fetch("/api/request-movie", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        tmdb_id: movieId,
                        type,
                        imdb_id: imdbId || "",
                        title: title || "",
                        year: year || null,
                      }),
                    });
                    setReported(true);
                  } catch { }
                }}
                disabled={reported}
                style={{
                  padding: "10px 20px",
                  borderRadius: "8px",
                  border: "1px solid rgba(232,184,75,0.4)",
                  background: "rgba(232,184,75,0.12)",
                  color: "#f2d38a",
                  fontSize: "0.85rem",
                  cursor: reported ? "default" : "pointer",
                  opacity: reported ? 0.6 : 1,
                }}
              >
                {reported ? <span style={{display:"flex",alignItems:"center",gap:"6px"}}><Check weight="bold" size={16} color="#7fd6a4" /> Terima kasih, sudah dilaporkan</span> : "Laporkan Film Ini"}
              </button>
            </>
          ) : (
            <>
              <div
                style={{
                  width: "52px",
                  height: "52px",
                  borderRadius: "50%",
                  border: "3px solid rgba(232,184,75,0.15)",
                  borderTopColor: "#e8b84b",
                  animation: "sp-dspin 1s linear infinite",
                }}
              />
              <p style={{ color: "#f2d38a", fontSize: "0.85rem", margin: 0 }}>{msg}</p>
            </>
          )}
        </div>
      )}

      {}
      {status === "ready" && isBuffering && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            zIndex: 3,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            pointerEvents: "none",
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: "10px",
              background: "rgba(0,0,0,0.45)",
              backdropFilter: "blur(10px)",
              WebkitBackdropFilter: "blur(10px)",
              border: "1px solid rgba(232,184,75,0.25)",
              borderRadius: "16px",
              padding: "18px 28px",
            }}
          >
            <div
              style={{
                width: "38px",
                height: "38px",
                borderRadius: "50%",
                border: "3px solid rgba(232,184,75,0.2)",
                borderTopColor: "#e8b84b",
                animation: "sp-dspin 0.8s linear infinite",
              }}
            />
            <span style={{ color: "#c9a96a", fontSize: "0.72rem", fontWeight: 600, letterSpacing: "0.04em" }}>
              {"Memuat…"}
            </span>
          </div>
        </div>
      )}

      {}
      {status === "ready" && subs.subsOn && !video.isEmbedMode && (
        <SubtitleOverlay cues={subs.activeCues} bottom={ctl ? 76 : 24} />
      )}

      {}
      {status === "ready" && (
        <PlayerControls
          playing={playing} cur={cur} dur={dur} muted={muted} vol={vol} ctl={ctl} fmt={video.fmt}
          onTogglePlay={video.togglePlay} onSkip={video.skip} onSeek={video.seekTo}
          onToggleMute={video.toggleMute} onVolume={video.setVolume}
          sourceTag={sourceTag} levels={levels} quality={quality}
          activeLabel={video.activeLabel} qOpen={qOpen} onToggleQ={() => setQOpen((o) => !o)}
          onAutoLevel={video.selectAuto} onSelectLevel={video.selectLevel}
          subsOn={subs.subsOn} onToggleSubs={subs.toggleSubs} onSubFile={subs.onSubFile}
          subLabel={subs.subLabel} subOffset={subs.subOffset}
          onNudge={subs.nudgeSubPersist} onResetOffset={subs.resetOffset}
          isPip={isPip} onTogglePip={video.togglePip}
          isFs={isFs} onToggleFullscreen={handleFullscreen}
          isEmbedMode={video.isEmbedMode}
        />
      )}

      {}
      {subs.subNote && (
        <div
          style={{
            position: "absolute",
            bottom: "52px",
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 3,
            background: "rgba(10,12,20,0.88)",
            border: "1px solid rgba(232,184,75,0.35)",
            color: "#f2d38a",
            fontSize: "0.75rem",
            padding: "6px 14px",
            borderRadius: "999px",
            whiteSpace: "nowrap",
            maxWidth: "90%",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {subs.subNote}
        </div>
      )}

      <style>{`
        @keyframes sp-dspin { to { transform: rotate(360deg); } }
        @keyframes sp-sub-fade {
          from { opacity: 0; transform: translateY(4px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  );
}
