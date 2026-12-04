import { Volume2, VolumeX, Square } from "lucide-react";
import { replySpeaker, useSpeech } from "../lib/speech";
import { useStore } from "../store";

export function AutoSpeakToggle() {
  const prefs = useStore((s) => s.prefs);
  return (
    <button
      type="button"
      className="auto-speak-toggle"
      aria-label="Speak replies automatically"
      aria-pressed={prefs.speak}
      onClick={() => useStore.getState().savePrefs({ speak: !prefs.speak })}
    >
      {prefs.speak ? <Volume2 size={17} /> : <VolumeX size={17} />}
      <span>{prefs.speak ? "Voice on" : "Voice off"}</span>
    </button>
  );
}
export function ReplyAudio({
  id,
  text,
  source,
  disabled = false,
}: {
  id: string;
  text: string;
  source: "cloud" | "laptop";
  disabled?: boolean;
}) {
  const speech = useSpeech();
  const active = speech.id === id && speech.status !== "idle";
  return (
    <div className="reply-audio-controls">
      <button
        type="button"
        className="reply-audio-button"
        disabled={disabled && !active}
        aria-label={active ? "Stop reading reply" : "Read reply aloud"}
        onClick={() =>
          active ? replySpeaker.stop() : replySpeaker.speak(text, id, source)
        }
      >
        {active ? <Square size={14} /> : <Volume2 size={16} />}
        <span>{active ? "Stop reading" : "Read aloud"}</span>
      </button>
      {active && (
        <span className="reply-audio-status" role="status">
          <i aria-hidden="true" />
          <i aria-hidden="true" />
          <i aria-hidden="true" />
          {speech.status === "speaking" ? "Speaking" : "Preparing audio…"}
        </span>
      )}
      {speech.failedId === id && (
        <p className="reply-audio-error" role="status">
          {speech.error}
        </p>
      )}
    </div>
  );
}
