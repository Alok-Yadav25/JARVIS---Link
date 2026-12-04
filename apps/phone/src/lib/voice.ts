import { useStore } from "../store";
import { audioLevel } from "../components/Orb";
import { link, toast, safely } from "./link";
import { replySpeaker } from "./speech";
import { b64 } from "./crypto";
class Voice {
  recognition: any;
  recorder?: MediaRecorder;
  stream?: MediaStream;
  context?: AudioContext;
  frame = 0;
  wake?: any;
  timer?: ReturnType<typeof setTimeout>;
  active = false;
  transcript = "";
  finalTranscript = "";
  cancelled = false;
  generation = 0;
  requesting = false;
  async start(forceRecord = false) {
    if (this.active) return this.stop();
    if (this.requesting) return;
    const generation = ++this.generation;
    const state = useStore.getState();
    if (!state.online || state.paused || state.active)
      return toast("Connect an available laptop before using the microphone.");
    if (!navigator.mediaDevices?.getUserMedia)
      return toast(
        "Microphone requires HTTPS or localhost. You can still type a command.",
      );
    try {
      replySpeaker.stop();
      this.requesting = true;
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (generation !== this.generation) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      this.stream = stream;
      this.requesting = false;
      this.active = true;
      this.cancelled = false;
      this.transcript = "";
      this.finalTranscript = "";
      this.context = new AudioContext();
      const analyser = this.context.createAnalyser();
      analyser.fftSize = 256;
      this.context.createMediaStreamSource(this.stream).connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const level = () => {
        analyser.getByteFrequencyData(data);
        audioLevel.current =
          data.reduce((a, b) => a + b, 0) / data.length / 255;
        this.frame = requestAnimationFrame(level);
      };
      level();
      useStore.setState({ orb: "listening" });
      navigator.vibrate?.(40);
      try {
        this.wake = await (navigator as any).wakeLock?.request("screen");
      } catch {
        /* optional */
      }
      const Speech = forceRecord
        ? undefined
        : window.SpeechRecognition || window.webkitSpeechRecognition;
      if (Speech) {
        this.recognition = new Speech();
        this.recognition.lang =
          state.prefs.language === "hinglish" ? "en-IN" : state.prefs.language;
        this.recognition.interimResults = true;
        this.recognition.continuous = false;
        this.recognition.onresult = (e: any) => {
          this.transcript = Array.from(e.results)
            .map((r: any) => r[0].transcript)
            .join(" ");
          this.finalTranscript = Array.from(e.results)
            .filter((r: any) => r.isFinal)
            .map((r: any) => r[0].transcript)
            .join(" ");
          useStore.setState({ toast: this.transcript });
        };
        this.recognition.onerror = (e: any) => {
          this.cancelled = true;
          toast(
            `Speech recognition: ${e.error}. Use recorded audio fallback in Settings or type a command.`,
          );
        };
        this.recognition.onend = () => {
          const text = this.finalTranscript;
          const cancel = this.cancelled;
          this.cleanup();
          if (text && !cancel) void safely(() => link.command(text));
        };
        this.recognition.start();
      } else this.record();
      this.timer = setTimeout(() => this.stop(), 30000);
    } catch (e) {
      this.cleanup();
      toast(e instanceof Error ? e.message : "Microphone permission denied.");
    }
  }
  async recordFallback() {
    await this.start(true);
  }
  record() {
    if (!window.MediaRecorder)
      throw new Error("Recording is unsupported here. Type your command.");
    const mime = [
      "audio/webm;codecs=opus",
      "audio/mp4",
      "audio/ogg;codecs=opus",
    ].find((t) => MediaRecorder.isTypeSupported(t));
    if (!mime)
      throw new Error("No supported audio recording format. Use text.");
    this.recorder = new MediaRecorder(this.stream!, {
      mimeType: mime,
      audioBitsPerSecond: 32000,
    });
    const chunks: Blob[] = [];
    this.recorder.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    this.recorder.onstop = async () => {
      const cancelled = this.cancelled;
      const blob = new Blob(chunks, { type: mime });
      this.cleanup();
      if (cancelled) return;
      if (blob.size > 900000)
        return toast("Audio is too large. Record a shorter command.");
      await safely(async () =>
        link.command("Voice recording", {
          audio: b64(await blob.arrayBuffer()),
          mime,
        }),
      );
    };
    this.recorder.start();
    toast("Recording securely. Tap the microphone again to send.");
  }
  stop(cancelled = false) {
    this.generation++;
    this.requesting = false;
    this.cancelled = cancelled;
    if (this.recognition)
      cancelled ? this.recognition.abort() : this.recognition.stop();
    else if (this.recorder) {
      if (this.recorder.state === "recording") this.recorder.stop();
    } else this.cleanup();
  }
  cleanup() {
    clearTimeout(this.timer);
    cancelAnimationFrame(this.frame);
    this.stream?.getTracks().forEach((t) => t.stop());
    void this.context?.close().catch(() => {});
    void this.wake?.release();
    this.requesting = false;
    this.recognition = undefined;
    this.recorder = undefined;
    this.active = false;
    audioLevel.current = 0;
    if (useStore.getState().orb === "listening")
      useStore.setState({ orb: "idle", toast: "" });
  }
}
export const voice = new Voice();
