import { create } from "zustand";
import { useStore } from "../store";

type Source = "cloud" | "laptop";
type Playback = {
  id: string;
  source: Source | "";
  status: "idle" | "starting" | "speaking";
  error: string;
  failedId: string;
};
export const useSpeech = create<Playback>(() => ({
  id: "",
  source: "",
  status: "idle",
  error: "",
  failedId: "",
}));
export const speechAvailable = () =>
  typeof window !== "undefined" &&
  "speechSynthesis" in window &&
  typeof window.SpeechSynthesisUtterance === "function";

export function spokenText(text: string) {
  let sources = false;
  const result = text
    .slice(0, 60000)
    .replace(/```[\s\S]*?```/g, " Code is shown in the text response. ")
    .replace(/!?\[([^\]]+)\]\(https?:\/\/[^\s)]+\)/g, (_, label) => {
      sources = true;
      return label;
    })
    .replace(/https?:\/\/[^\s<>]+/g, () => {
      sources = true;
      return "";
    })
    .replace(/^[ \t]*(?:#{1,6}\s+|>\s*|[-*+]\s+)/gm, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/(^|\s)\*([^*\s][^*]*?)\*(?=\s|[.,!?:;]|$)/g, "$1$2")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/(^|\s)_([^_\s][^_]*?)_(?=\s|[.,!?:;]|$)/g, "$1$2")
    .replace(/\*/g, " times ")
    .replace(/[`~]/g, "")
    .replace(/_/g, " ")
    .replace(/\|/g, ", ")
    .replace(/\s+/g, " ")
    .trim();
  return (
    result +
    (sources ? " Sources and links are available in the text response." : "")
  );
}

export function speechChunks(text: string, size = 240) {
  const chunks: string[] = [];
  let current = "";
  for (const word of text.split(/\s+/u)) {
    if (!word) continue;
    if (current && current.length + word.length + 1 > size) {
      chunks.push(current);
      current = "";
    }
    const letters = Array.from(word);
    while (letters.length > size) chunks.push(letters.splice(0, size).join(""));
    const remainder = letters.join("");
    current = current ? current + " " + remainder : remainder;
    if (/[.!?।]$/.test(current) && current.length > 100) {
      chunks.push(current);
      current = "";
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

class ReplySpeaker {
  generation = 0;
  utterance?: SpeechSynthesisUtterance;
  timer?: ReturnType<typeof setTimeout>;
  stop(source?: Source) {
    if (source && useSpeech.getState().source !== source) return;
    this.generation++;
    clearTimeout(this.timer);
    if (this.utterance) {
      this.utterance.onstart = null;
      this.utterance.onend = null;
      this.utterance.onerror = null;
    }
    this.utterance = undefined;
    if (speechAvailable()) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        /* Text remains available. */
      }
    }
    useSpeech.setState({
      id: "",
      source: "",
      status: "idle",
      error: "",
      failedId: "",
    });
    const state = useStore.getState();
    if (state.orb === "speaking" && !state.active && !state.approval)
      useStore.setState({ orb: state.online ? "idle" : "offline" });
  }
  speak(text: string, id: string, source: Source) {
    this.stop();
    if (!speechAvailable()) {
      useSpeech.setState({
        failedId: id,
        error:
          "Spoken replies are unavailable in this browser. Your full text reply is still here.",
      });
      return;
    }
    const chunks = speechChunks(spokenText(text));
    if (!chunks.length) return;
    const generation = this.generation;
    const prefs = useStore.getState().prefs;
    const language = /[\u0900-\u097f]/u.test(text)
      ? "hi-IN"
      : prefs.language === "hinglish"
        ? "en-IN"
        : prefs.language;
    useSpeech.setState({
      id,
      source,
      status: "starting",
      error: "",
      failedId: "",
    });
    const fail = (message: string) => {
      if (generation !== this.generation) return;
      this.stop();
      useSpeech.setState({ failedId: id, error: message });
    };
    const next = (index: number) => {
      if (generation !== this.generation) return;
      if (index >= chunks.length) {
        this.stop();
        return;
      }
      try {
        const utterance = new SpeechSynthesisUtterance(chunks[index]);
        this.utterance = utterance; // Retain it while the device voice engine is speaking.
        const voices = window.speechSynthesis.getVoices();
        const voice =
          voices.find((v) => v.voiceURI === prefs.voice) ||
          voices.find(
            (v) =>
              v.lang.toLowerCase() === language.toLowerCase() && v.localService,
          ) ||
          voices.find((v) => v.lang.toLowerCase() === language.toLowerCase()) ||
          voices.find((v) => v.lang.slice(0, 2) === language.slice(0, 2));
        utterance.voice = voice || null;
        utterance.lang = voice?.lang || language;
        utterance.rate = Math.min(1.5, Math.max(0.6, prefs.speed));
        utterance.onstart = () => {
          if (generation !== this.generation) return;
          clearTimeout(this.timer);
          useSpeech.setState({ status: "speaking" });
          const state = useStore.getState();
          if (
            source === "laptop" &&
            !state.active &&
            !state.approval &&
            !state.paused
          )
            useStore.setState({ orb: "speaking" });
          this.timer = setTimeout(
            () =>
              fail(
                "Audio stopped responding. Tap Read aloud to try again; your text reply is unchanged.",
              ),
            90000,
          );
        };
        utterance.onend = () => {
          if (generation !== this.generation) return;
          clearTimeout(this.timer);
          next(index + 1);
        };
        utterance.onerror = (event) =>
          fail(
            event.error === "not-allowed"
              ? "Your browser needs a tap to play audio. Tap Read aloud to hear this reply."
              : "Audio could not play. Tap Read aloud to retry, or continue with the text reply.",
          );
        clearTimeout(this.timer);
        this.timer = setTimeout(
          () => fail("Audio did not start. Tap Read aloud to hear this reply."),
          8000,
        );
        window.speechSynthesis.speak(utterance);
      } catch {
        fail(
          "Audio could not play on this device. Your full text reply is still available.",
        );
      }
    };
    next(0);
  }
  auto(text: string, id: string, source: Source) {
    if (useStore.getState().prefs.speak && !document.hidden)
      this.speak(text, id, source);
  }
}
export const replySpeaker = new ReplySpeaker();
useStore.subscribe((state, previous) => {
  if (
    (previous.prefs.speak && !state.prefs.speak) ||
    state.page !== previous.page ||
    (!previous.paused && state.paused) ||
    (state.active && state.active !== previous.active) ||
    (state.orb === "listening" && previous.orb !== "listening")
  )
    replySpeaker.stop();
});
if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) replySpeaker.stop();
  });
  window.addEventListener("pagehide", () => replySpeaker.stop());
}
