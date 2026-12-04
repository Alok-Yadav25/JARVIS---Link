import { useEffect, useState } from "react";
import {
  Volume2,
  Languages,
  ShieldCheck,
  Sun,
  Moon,
  Download,
  Radio,
  Folder,
  Trash2,
  Mic,
  Laptop,
  Sparkles,
  RefreshCw,
  LockKeyhole,
} from "lucide-react";
import { useStore } from "../store";
import { link, safely, toast, validateRelay } from "../lib/link";
import { voice } from "../lib/voice";
import { replySpeaker } from "../lib/speech";
import CloudAccount from "../components/CloudAccount";
import { capabilities } from "../capabilities";

export default function Settings({
  onPrompt,
  onWorkspace,
}: {
  onPrompt?: (text: string) => void;
  onWorkspace?: () => void;
}) {
  const state = useStore();
  const [relay, setRelay] = useState(state.prefs.relay);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  useEffect(() => {
    const load = () => setVoices(window.speechSynthesis?.getVoices() || []);
    load();
    window.speechSynthesis?.addEventListener("voiceschanged", load);
    if (state.online)
      void safely(() => link.send({ type: "settings.request" }));
    return () =>
      window.speechSynthesis?.removeEventListener("voiceschanged", load);
  }, []);
  return (
    <div className="page-content">
      <div className="page-heading">
        <div>
          <span className="eyebrow">MAKE IT YOURS</span>
          <h1>Settings</h1>
          <p>Your voice, your preferences, your control.</p>
        </div>
        <div className="outlined-icon">
          <SettingsGlyph />
        </div>
      </div>
      <button className="button outline" onClick={onWorkspace}>
        <Laptop size={17} />
        Laptop setup, files & console
      </button>
      <div className="settings-grid">
        <CloudAccount />
        <section className="panel settings-panel groq-panel">
          <h3>
            <Sparkles size={18} />
            Laptop intelligence
          </h3>
          <p className="provider-state">
            {!state.online
              ? "Connect a laptop to check Groq"
              : state.groq?.configured
                ? state.groq.cloud
                  ? "Using your cloud AI connection"
                  : "Key configured on your laptop"
                : state.groq
                  ? "Groq key needed"
                  : "Checking laptop configuration…"}
          </p>
          <p className="muted">
            Connect your saved cloud key above to use Groq with laptop tools.
            Pairing and local approvals still control every computer action.
          </p>
          {state.online && state.groq && (
            <dl className="provider-models">
              <div>
                <dt>Planner</dt>
                <dd>{state.groq.models.planner}</dd>
              </div>
              <div>
                <dt>Available tools</dt>
                <dd>{state.groq.tool_count}</dd>
              </div>
              <div>
                <dt>Steps per task</dt>
                <dd>{state.groq.max_steps}</dd>
              </div>
            </dl>
          )}
          <p className="muted">
            This status confirms the laptop’s connection is configured. API
            access still depends on Groq model permissions and available quota.
          </p>
          <button
            className="button ghost full"
            disabled={!state.online}
            onClick={() =>
              void safely(() => link.send({ type: "settings.request" }))
            }
          >
            <RefreshCw size={16} />
            Refresh Groq status
          </button>
          {state.online && state.groq?.cloud && (
            <button
              className="button ghost full"
              disabled={!!state.active}
              onClick={() =>
                void safely(() =>
                  link.send({ type: "settings.cloud.disconnect" }),
                )
              }
            >
              Disconnect laptop AI
            </button>
          )}
        </section>
        <section className="panel settings-panel task-library">
          <h3>
            <Sparkles size={18} />
            Explore what you can do
          </h3>
          <p className="muted">
            Choose an idea to start a draft. Groq handles the conversation;
            laptop tools run through your existing approvals.
          </p>
          <div className="capability-list">
            {capabilities.map((item) => (
              <button key={item.title} onClick={() => onPrompt?.(item.prompt)}>
                <strong>{item.title}</strong>
                <span>{item.description}</span>
              </button>
            ))}
          </div>
          <p className="muted">
            Research needs internet. File tools stay inside allowed folders;
            actions remain sequential with a six-step limit.
          </p>
        </section>
        <section className="panel settings-panel">
          <h3>
            <Languages size={18} />
            Voice & language
          </h3>
          <label className="field-label" htmlFor="language">
            Recognition language
          </label>
          <select
            id="language"
            value={state.prefs.language}
            onChange={(e) => state.savePrefs({ language: e.target.value })}
          >
            <option value="en-IN">English (India)</option>
            <option value="hi-IN">हिन्दी (India)</option>
            <option value="hinglish">Hinglish</option>
          </select>
          <label className="toggle-row">
            <span>
              <strong>Speak responses</strong>
              <small>Cloud and laptop replies, in text and speech</small>
            </span>
            <input
              type="checkbox"
              checked={state.prefs.speak}
              onChange={(e) => state.savePrefs({ speak: e.target.checked })}
            />
          </label>
          <label className="field-label" htmlFor="voice">
            Speaking voice
          </label>
          <select
            id="voice"
            value={state.prefs.voice}
            onChange={(e) => state.savePrefs({ voice: e.target.value })}
          >
            <option value="">System default</option>
            {voices.map((v) => (
              <option key={v.voiceURI} value={v.voiceURI}>
                {v.name} ({v.lang})
              </option>
            ))}
          </select>
          <label className="field-label" htmlFor="speed">
            Speaking speed · {state.prefs.speed.toFixed(1)}×
          </label>
          <input
            id="speed"
            className="range-input"
            type="range"
            min="0.6"
            max="1.5"
            step="0.1"
            value={state.prefs.speed}
            onChange={(e) => state.savePrefs({ speed: +e.target.value })}
          />
          <button
            className="button ghost full"
            onClick={() =>
              replySpeaker.speak(
                "Hello. I’m JARVIS. You can read my replies and hear them aloud.",
                "voice-preview",
                "cloud",
              )
            }
          >
            <Volume2 size={16} />
            Test speaking voice
          </button>
          <p className="muted">
            Voice availability and processing depend on your browser and device.
            If automatic audio is blocked, tap Read aloud on a reply. Text
            always stays visible.
          </p>
          <button
            className="button ghost full"
            onClick={() => void safely(() => voice.recordFallback())}
          >
            <Mic size={16} />
            Record with Groq Whisper
          </button>
          <small className="muted">
            Audio goes encrypted to your laptop, then to Groq. Browser speech
            recognition may use your browser’s speech service.
          </small>
        </section>
        <section className="panel settings-panel">
          <h3>
            <Radio size={18} />
            Connection
          </h3>
          <label className="field-label" htmlFor="relay-url">
            Relay WebSocket URL
          </label>
          <input
            id="relay-url"
            value={relay}
            onChange={(e) => setRelay(e.target.value)}
            placeholder="wss://your-relay.onrender.com/ws"
          />
          <button
            className="button primary full"
            onClick={() =>
              void safely(async () => {
                validateRelay(relay);
                state.savePrefs({ relay });
                await link.connect(relay);
                toast("Relay configuration saved.");
              })
            }
          >
            Save & reconnect
          </button>
          <div className="info-box">
            <LockKeyhole size={17} />
            <p>
              Laptop control messages are encrypted device to device. Cloud AI
              requests use your account’s separately encrypted Groq key.
            </p>
          </div>
          <h3 className="spaced">
            <Sun size={18} />
            Appearance
          </h3>
          <div className="theme-options">
            {["dark", "light"].map((theme) => (
              <button
                key={theme}
                className={state.prefs.theme === theme ? "selected" : ""}
                onClick={() => state.savePrefs({ theme })}
              >
                {theme === "dark" ? <Moon size={18} /> : <Sun size={18} />}
                <span>{theme === "dark" ? "Midnight" : "Daylight"}</span>
              </button>
            ))}
          </div>
        </section>
        <section className="panel settings-panel">
          <h3>
            <Folder size={18} />
            Allowed folders
          </h3>
          <p className="muted">
            Managed locally in your laptop’s config. The phone cannot expand
            access.
          </p>
          {state.roots.length ? (
            state.roots.map((root) => (
              <div className="root-row" key={root}>
                <Folder size={17} />
                <code>{root}</code>
                <ShieldCheck size={15} />
              </div>
            ))
          ) : (
            <div className="empty-inline">
              Connect a laptop to view its folders.
            </div>
          )}
          <h3 className="spaced">Conversation memory</h3>
          {Object.entries(state.memory).map(([key, value]) => (
            <div className="memory-row" key={key}>
              <span>
                <strong>{key}</strong>
                <small>{value}</small>
              </span>
              <button
                className="icon-button"
                aria-label={`Forget ${key}`}
                onClick={() =>
                  void safely(() => link.send({ type: "memory.delete", key }))
                }
              >
                <Trash2 size={17} />
              </button>
            </div>
          ))}
          {!Object.keys(state.memory).length && (
            <p className="muted">No saved facts on this laptop.</p>
          )}
          <button
            className="button ghost full"
            onClick={() =>
              void safely(() => link.send({ type: "conversation.clear" }))
            }
          >
            Clear conversation context
          </button>
        </section>
        <section className="panel settings-panel">
          <h3>
            <ShieldCheck size={18} />
            Privacy & safety
          </h3>
          <div className="privacy-item">
            <CheckGlyph />
            <span>
              <strong>Encrypted device to device</strong>
              <small>P-256 identity and AES-256-GCM sessions</small>
            </span>
          </div>
          <div className="privacy-item">
            <CheckGlyph />
            <span>
              <strong>Exact action approvals</strong>
              <small>Required for sensitive and destructive tools</small>
            </span>
          </div>
          <div className="privacy-item">
            <CheckGlyph />
            <span>
              <strong>Local audit trail</strong>
              <small>Command history stays on your laptop</small>
            </span>
          </div>
          <button
            className="button ghost full"
            onClick={() =>
              void safely(() => link.send({ type: "audit.request" })).then(() =>
                state.update({ page: "history" }),
              )
            }
          >
            <Download size={16} />
            View & export audit log
          </button>
          <p className="muted">
            Use Emergency stop in the menu or the power button to pause all
            tools. Only a local laptop action can resume execution.
          </p>
        </section>
      </div>
    </div>
  );
}
function SettingsGlyph() {
  return <Laptop size={27} />;
}
function CheckGlyph() {
  return <ShieldCheck size={19} />;
}
