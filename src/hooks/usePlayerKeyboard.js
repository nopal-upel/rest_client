
import { useEffect, useCallback, useRef } from "react";

export default function usePlayerKeyboard({
  videoRef,
  playing,
  onTogglePlay,
  onSeek,
  onToggleMute,
  onVolume,
  onToggleFullscreen,
  muted,
  vol,
  enabled = true,
}) {
  const handlerRef = useRef(null);
  useEffect(() => {
    handlerRef.current = {
      onTogglePlay,
      onSeek,
      onToggleMute,
      onVolume,
      onToggleFullscreen,
    };
  }, [onTogglePlay, onSeek, onToggleMute, onVolume, onToggleFullscreen]);

  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (e) => {
      const target = e.target;
      if (
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.isContentEditable
      ) {
        return;
      }

      const handlers = handlerRef.current;
      if (!handlers) return;

      switch (e.code) {
        case "Space":
        case "KeyK":
          e.preventDefault();
          handlers.onTogglePlay?.();
          break;

        case "KeyF":
          e.preventDefault();
          handlers.onToggleFullscreen?.();
          break;

        case "KeyM":
          e.preventDefault();
          handlers.onToggleMute?.();
          break;

        case "ArrowLeft":
          e.preventDefault();
          handlers.onSeek?.(-10);
          break;

        case "ArrowRight":
          e.preventDefault();
          handlers.onSeek?.(10);
          break;

        case "ArrowUp":
          e.preventDefault();
          handlers.onVolume?.(Math.min(1, (vol ?? 1) + 0.1));
          break;

        case "ArrowDown":
          e.preventDefault();
          handlers.onVolume?.(Math.max(0, (vol ?? 1) - 0.1));
          break;

        case "Digit0":
          e.preventDefault();
          handlers.onSeek?.(0);
          break;

        case "Digit1":
        case "Digit2":
        case "Digit3":
        case "Digit4":
        case "Digit5":
        case "Digit6":
        case "Digit7":
        case "Digit8":
        case "Digit9":
          e.preventDefault();
          const percent = parseInt(e.code.replace("Digit", ""), 10) * 10;
          handlers.onSeek?.(percent);
          break;

        default:
          break;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [enabled, vol]);
}