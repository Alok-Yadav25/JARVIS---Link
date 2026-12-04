import { useEffect, useRef, useState } from "react";
import {
  Cloud,
  Laptop,
  Mic,
  Send,
  Square,
  Sparkles,
  Settings,
  Trash2,
} from "lucide-react";
import { useReducedMotion } from "framer-motion";
import { cancelCloud, sendCloud, useCloud } from "../lib/cloud";
import { ReplyAudio, AutoSpeakToggle } from "../components/ReplyAudio";
import { replySpeaker } from "../lib/speech";
import { toast } from "../lib/link";
import { useStore } from "../store";

function Answer({ text }: { text: string }) {
  return (
    <p className="cloud-answer">
      {text.split(/(https?:\/\/[^\s<>\])]+)/g).map((part, i) =>
        /^https?:\/\//.test(part) ? (
          <a key={i} href={part} target="_blank" rel="noreferrer">
            {part}
          </a>
        ) : (
          part
        ),
      )}
    </p>
  );
}
export default function CloudAssistant({
  onSettings,
  onLaptop,
}: {
  onSettings: () => void;
  onLaptop: () => void;
}) {
  const cloud = useCloud(),
    prefs = useStore((s) => s.prefs),
    reduced = useReducedMotion();
  const text = cloud.draft,
    mode = cloud.mode;
  const setText = (draft: string) => useCloud.setState({ draft });
  const setMode = (mode: string) => useCloud.setState({ mode });
  const [listening, setListening] = useState(false);
  const speech = useRef<any>(),
    end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({
      behavior: reduced ? "instant" : "smooth",
      block: "nearest",
    });
  }, [cloud.entries, cloud.pending]);
  useEffect(
    () => () => {
      replySpeaker.stop("cloud");
      if (speech.current) {
        speech.current.onend = null;
        speech.current.onresult = null;
        speech.current.onerror = null;
        speech.current.abort();
      }
    },
    [],
  );
  const submit = (prompt = text) => {
    if (!prompt.trim() || cloud.pending) return;
    if (speech.current) {
      speech.current.onend = null;
      speech.current.onresult = null;
      speech.current.onerror = null;
      speech.current.abort();
      speech.current = undefined;
      setListening(false);
    }
    setText("");
    void sendCloud(prompt.trim(), mode).catch((e) => {
      setText(prompt);
      toast(e.message);
    });
  };
  const microphone = () => {
    if (listening) {
      speech.current?.stop();
      return;
    }
    replySpeaker.stop();
    const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Speech)
      return toast(
        "Speech recognition is unavailable in this browser. Type your cloud request, or use Laptop controls for recorded audio.",
      );
    const recognition = new Speech();
    speech.current = recognition;
    recognition.lang = prefs.language === "hinglish" ? "en-IN" : prefs.language;
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.onresult = (e: any) => {
      if (speech.current !== recognition) return;
      setText(
        Array.from(e.results)
          .map((r: any) => r[0].transcript)
          .join(" "),
      );
    };
    recognition.onerror = () => {
      if (speech.current !== recognition) return;
      setListening(false);
      toast(
        "Speech recognition could not finish. Check microphone permission or type your request.",
      );
    };
    recognition.onend = () => {
      if (speech.current === recognition) {
        speech.current = undefined;
        setListening(false);
      }
    };
    try {
      recognition.start();
      setListening(true);
    } catch {
      recognition.onresult = null;
      recognition.onend = null;
      recognition.onerror = null;
      try {
        recognition.abort();
      } catch {
        /* Startup may have failed before capture began. */
      }
      speech.current = undefined;
      setListening(false);
      toast(
        "Microphone could not start. Check microphone permission or type your message instead.",
      );
    }
  };
  return (
    <div className="page-content cloud-page">
      <div className="cloud-topline">
        <span>
          <Cloud size={17} />
          CLOUD ASSISTANT
        </span>
        <AutoSpeakToggle />
        <button className="button ghost" onClick={onLaptop}>
          <Laptop size={17} />
          Laptop controls
        </button>
      </div>
      {!cloud.entries.length ? (
        <div className="cloud-welcome">
          <div className="cloud-orb">
            {reduced ? (
              <img src="/media/aira-orb-poster.webp" alt="" />
            ) : (
              <video
                src="/media/aira-orb.mp4"
                poster="/media/aira-orb-poster.webp"
                autoPlay
                loop
                muted
                playsInline
                aria-hidden="true"
              />
            )}
          </div>
          <span className="eyebrow">AN IDEA IS ALL IT TAKES</span>
          <h1>
            A little spark.
            <br />A lot of possibility.
          </h1>
          <p>
            Think it through. Find the words. Explore what’s next.
            <br />
            Your Groq assistant works without a laptop.
          </p>
          <div className="cloud-ideas">
            {[
              {
                label: "Shape an idea",
                prompt:
                  "Help me turn an idea into a practical plan. Ask me what I’m working on.",
              },
              {
                label: "Write something better",
                prompt:
                  "Help me write a clear professional message. Ask who it is for and what I want to say.",
              },
              {
                label: "Research a topic",
                prompt:
                  "Help me research a topic with current sources. Ask what I want to explore.",
              },
            ].map((idea, i) => (
              <button
                key={idea.label}
                onClick={() => {
                  setText(idea.prompt);
                  setMode(i === 2 ? "research" : i === 1 ? "write" : "chat");
                }}
              >
                <Sparkles size={17} />
                {idea.label}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <>
          <div className="cloud-conversation-head">
            <h1>Your conversation</h1>
            <button
              className="button ghost"
              disabled={cloud.pending}
              onClick={() => {
                replySpeaker.stop("cloud");
                useCloud.setState({ entries: [] });
              }}
            >
              <Trash2 size={16} />
              Clear chat
            </button>
          </div>
          <div className="cloud-messages" aria-live="polite">
            {cloud.entries.map((e) => (
              <section key={e.id} className="cloud-turn">
                <div className="cloud-prompt">
                  <span>You · {e.mode}</span>
                  <p>{e.text}</p>
                </div>
                <div className="cloud-response">
                  <strong>
                    <Sparkles size={16} />
                    JARVIS
                  </strong>
                  {e.result ? (
                    <>
                      <Answer text={e.result} />
                      <ReplyAudio
                        id={"cloud:" + e.id}
                        text={e.result}
                        source="cloud"
                        disabled={listening}
                      />
                    </>
                  ) : e.error ? (
                    <p className="cloud-error" role="status">
                      {e.error}
                    </p>
                  ) : (
                    <p className="cloud-working">
                      {mode === "research"
                        ? "Searching and thinking…"
                        : "Thinking it through…"}
                    </p>
                  )}
                </div>
              </section>
            ))}
            <div ref={end} />
          </div>
        </>
      )}
      {!cloud.user?.configured && (
        <div className="cloud-onboarding">
          <KeyMessage signedIn={!!cloud.user} />
          <button className="button primary" onClick={onSettings}>
            <Settings size={16} />
            {cloud.user ? "Add Groq key" : "Set up AI connection"}
          </button>
        </div>
      )}
      <form
        className="cloud-composer"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <label className="sr-only" htmlFor="cloud-prompt">
          Message cloud assistant
        </label>
        <textarea
          id="cloud-prompt"
          value={text}
          maxLength={8000}
          onChange={(e) => setText(e.target.value)}
          placeholder="What’s on your mind?"
          disabled={cloud.pending}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
        />
        <div className="cloud-composer-tools">
          <label>
            <span className="sr-only">Cloud task type</span>
            <select
              aria-label="Cloud task type"
              value={mode}
              disabled={cloud.pending}
              onChange={(e) => setMode(e.target.value)}
            >
              <option value="chat">Chat & plan</option>
              <option value="write">Writing</option>
              <option value="research">Web research</option>
            </select>
          </label>
          <div>
            {cloud.pending ? (
              <button
                type="button"
                className="button outline"
                onClick={cancelCloud}
              >
                <Square size={15} />
                Cancel request
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className={`icon-button ${listening ? "is-listening" : ""}`}
                  aria-label={
                    listening
                      ? "Finish cloud dictation"
                      : "Dictate cloud message"
                  }
                  onClick={microphone}
                >
                  <Mic size={21} />
                </button>
                <button
                  className="button primary"
                  disabled={!text.trim() || !cloud.user?.configured}
                >
                  <Send size={17} />
                  Send
                </button>
              </>
            )}
          </div>
        </div>
      </form>
      <p className="cloud-footnote">
        {listening
          ? "Listening. Review the transcript before sending."
          : "Cloud chat stays in this tab. Check important answers. Research uses Groq’s web search and may incur additional usage."}
      </p>
    </div>
  );
}
function KeyMessage({ signedIn }: { signedIn: boolean }) {
  return (
    <p>
      <strong>
        {signedIn
          ? "Bring your own intelligence."
          : "Make it yours in a minute."}
      </strong>
      <span>
        {signedIn
          ? "Add your Groq key once in Settings."
          : "Create an account, then securely connect your Groq key."}
      </span>
    </p>
  );
}
