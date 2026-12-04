import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Bell,
  List,
  Mic,
  Paperclip,
  ChevronDown,
  X,
  Send,
  CirclePause,
  Square,
  Power,
  ArrowLeft,
  Laptop,
  History,
  Settings,
  Plus,
  ShieldCheck,
  LayoutGrid,
  Play,
  CircleHelp,
} from "lucide-react";
import { hydrate, useStore, type Entry } from "./store";
import { link, safely, toast } from "./lib/link";
import { replySpeaker } from "./lib/speech";
import { ReplyAudio, AutoSpeakToggle } from "./components/ReplyAudio";
import { voice } from "./lib/voice";
import Orb from "./components/Orb";
import { PhoneFrame, RoobiniumMark } from "./components/PhoneFrame";
import Pairing from "./components/Pairing";
import Confirm from "./components/Confirm";
import { Cards } from "./components/Cards";
import Devices from "./screens/Devices";
import HistoryScreen from "./screens/History";
import { reference } from "./reference";
import { liveSuggestions } from "./capabilities";
import Landing from "./screens/Landing";
import { consumePairingInvite, type PairingInvite } from "./lib/pairingInvite";
import SiteFooter from "./components/SiteFooter";
const AccountScreen = lazy(() => import("./screens/Account"));
const SettingsScreen = lazy(() => import("./screens/Settings"));
import { refreshCloud, useCloud } from "./lib/cloud";
const WorkspaceScreen = lazy(() => import("./screens/LaptopWorkspace"));
const CloudScreen = lazy(() => import("./screens/CloudAssistant"));
const HelpScreen = lazy(() => import("./screens/Help"));
type View = "home" | "voice" | "chat";

function useFit() {
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const resize = () =>
      setScale(Math.min(innerWidth / 1800, innerHeight / 1350));
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  return scale;
}
function Sparkle() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="m10 2 2.7 6.7L19 11l-6.3 2.3L10 20l-2.7-6.7L1 11l6.3-2.3L10 2Zm9-2 1.4 3.6L24 5l-3.6 1.4L19 10l-1.4-3.6L14 5l3.6-1.4L19 0Z" />
    </svg>
  );
}
function Header({
  onMenu,
  onHistory,
  preview = false,
}: {
  onMenu?: () => void;
  onHistory?: () => void;
  preview?: boolean;
}) {
  return (
    <header className="aira-header">
      <div className="aira-identity">
        <RoobiniumMark />
        <div>
          <span>{preview ? reference.name : "JARVIS Link"}</span>
          <strong>Welcome back</strong>
        </div>
      </div>
      <div className="aira-header-actions">
        <button
          aria-label="Activity"
          onClick={onHistory}
          tabIndex={preview ? -1 : 0}
        >
          <Bell size={19} strokeWidth={1.4} />
        </button>
        <button
          aria-label="Open navigation"
          onClick={onMenu}
          tabIndex={preview ? -1 : 0}
        >
          <List size={19} strokeWidth={1.5} />
        </button>
      </div>
    </header>
  );
}
function HomeContent({
  text = "",
  setText,
  submit,
  onMic,
  onFiles,
  onModel,
  onSuggestion,
  preview = false,
}: {
  text?: string;
  setText?: (text: string) => void;
  submit?: () => void;
  onMic?: () => void;
  onFiles?: () => void;
  onModel?: () => void;
  onSuggestion?: (text: string) => void;
  preview?: boolean;
}) {
  return (
    <>
      <div className="aira-home-intro">
        <h1>
          What are we
          <br />
          building today?
        </h1>
      </div>
      <form
        className="aira-home-composer"
        onSubmit={(event) => {
          event.preventDefault();
          submit?.();
        }}
      >
        <textarea
          aria-label="Type a command"
          placeholder={reference.placeholder}
          value={text}
          readOnly={preview}
          tabIndex={preview ? -1 : 0}
          onChange={(event) => setText?.(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              submit?.();
            }
          }}
        />
        <div className="composer-tools">
          <div>
            <button
              type="button"
              className="attachment-button"
              aria-label="Browse laptop files"
              onClick={onFiles}
              tabIndex={preview ? -1 : 0}
            >
              <Paperclip size={22} strokeWidth={1.5} />
            </button>
            <button
              type="button"
              className="model-selector"
              onClick={onModel}
              aria-label={
                preview
                  ? "Reference model Opus 4.8"
                  : "Model and voice settings"
              }
              tabIndex={preview ? -1 : 0}
            >
              {preview ? reference.model : "Groq"}
              <ChevronDown size={15} />
            </button>
          </div>
          <button
            type={text ? "submit" : "button"}
            className="orange-mic"
            aria-label={text ? "Send command" : "Start voice command"}
            onClick={text ? undefined : onMic}
            tabIndex={preview ? -1 : 0}
          >
            {text ? <Send size={22} /> : <Mic size={24} strokeWidth={1.7} />}
          </button>
        </div>
      </form>
      <div className="aira-suggestions" aria-label="Suggested prompts">
        {(preview
          ? reference.suggestions
          : liveSuggestions.map((item) => item.title)
        ).map((suggestion, i) => (
          <button
            className="suggestion-card"
            key={suggestion}
            tabIndex={preview ? -1 : 0}
            onClick={() => onSuggestion?.(liveSuggestions[i].prompt)}
          >
            <Sparkle />
            <span>
              {!preview ? (
                suggestion
              ) : i === 0 ? (
                <>
                  Deploy
                  <br />
                  autonomous agent
                </>
              ) : i === 1 ? (
                <>
                  Optimize gas
                  <br />
                  for ZK-proofs
                </>
              ) : (
                suggestion
              )}
            </span>
          </button>
        ))}
      </div>
    </>
  );
}
function VoiceContent({
  preview = false,
  onClose,
  onMic,
  onCancel,
  onSend,
  transcript,
}: {
  preview?: boolean;
  onClose?: () => void;
  onMic?: () => void;
  onCancel?: () => void;
  onSend?: () => void;
  transcript?: string;
}) {
  const state = useStore();
  const labels: Record<string, string> = {
    offline: "Your laptop is offline.",
    idle: "Aira is ready.",
    listening: "Aira is listening...",
    thinking: "Aira is thinking...",
    executing: "Aira is working...",
    speaking: "Aira is speaking...",
    approval: "Your approval is needed.",
    error: "Let’s try that again.",
  };
  return (
    <>
      <button
        className="close-chat"
        onClick={onClose}
        tabIndex={preview ? -1 : 0}
      >
        <X size={16} strokeWidth={1.4} />
        Close chat
      </button>
      <div className="voice-orb-position">
        <Orb preview={preview} />
      </div>
      <p className="aira-voice-status" aria-live={preview ? "off" : "polite"}>
        {preview
          ? "Aira is listening..."
          : state.paused
            ? "Execution is paused."
            : labels[state.orb]}
      </p>
      <p className="aira-transcript">
        {preview ? (
          <>
            Deploy an autonomous
            <br />
            AI agent to monitor liquidity
            <br />
            pools. Make it a tactical
            <br />
            trading bot.
          </>
        ) : (
          transcript || "What would you like to do?"
        )}
      </p>
      <div className="aira-voice-controls">
        <button
          className="voice-side-control"
          aria-label="Cancel task"
          onClick={onCancel}
          tabIndex={preview ? -1 : 0}
        >
          <CirclePause size={17} strokeWidth={1.5} />
        </button>
        <div
          className={`voice-mic-ring ${state.orb === "listening" && !preview ? "is-listening" : ""}`}
        >
          <button
            className="orange-mic"
            onClick={onMic}
            aria-label={
              state.orb === "listening" && !preview
                ? "Stop listening and send"
                : "Start voice command"
            }
            tabIndex={preview ? -1 : 0}
          >
            <Mic size={30} strokeWidth={1.7} />
          </button>
        </div>
        <button
          className="voice-side-control"
          aria-label="Send voice command"
          onClick={onSend}
          tabIndex={preview ? -1 : 0}
        >
          <Send size={19} strokeWidth={1.5} />
        </button>
      </div>
    </>
  );
}
function ChatMessage({
  role,
  text,
  children,
}: {
  role: "user" | "assistant";
  text: string;
  children?: React.ReactNode;
}) {
  return (
    <div className={`aira-message aira-message-${role}`}>
      {role === "assistant" && <Orb preview small />}
      <div className="aira-bubble">
        <p>{text}</p>
        {children}
      </div>
    </div>
  );
}
function ReferenceChat({ count = 4 }: { count?: number }) {
  return (
    <>
      <button className="close-chat" tabIndex={-1}>
        <X size={16} strokeWidth={1.4} />
        Close chat
      </button>
      <div className="aira-chat-messages reference-chat">
        {reference.messages.slice(0, count).map((message, i) => (
          <ChatMessage key={i} role={message.role} text={message.text} />
        ))}
        {count >= 4 && <p className="aira-working">Aira is working...</p>}
      </div>
      <div className="aira-chat-composer reference-composer">
        <Paperclip size={22} strokeWidth={1.4} />
        <span>Ask AI a question</span>
        <Mic size={23} strokeWidth={1.6} />
      </div>
    </>
  );
}
function LiveChat({
  entries,
  text,
  setText,
  submit,
  onClose,
  onMic,
  onFiles,
}: {
  entries: Entry[];
  text: string;
  setText: (text: string) => void;
  submit: () => void;
  onClose: () => void;
  onMic: () => void;
  onFiles: () => void;
}) {
  const state = useStore();
  const feed = useRef<HTMLDivElement>(null);
  useEffect(() => {
    feed.current?.scrollTo({
      top: feed.current.scrollHeight,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }, [entries]);
  return (
    <>
      <button className="close-chat" onClick={onClose}>
        <X size={16} strokeWidth={1.4} />
        Close chat
      </button>
      <div className="laptop-speech-toggle">
        <AutoSpeakToggle />
      </div>
      <div
        ref={feed}
        className="aira-chat-messages live-chat"
        role="log"
        aria-label="Conversation"
      >
        {entries.length ? (
          [...entries].reverse().map((entry) => (
            <div className="aira-turn" key={entry.id}>
              <ChatMessage role="user" text={entry.text} />
              <div
                className={
                  entry.id === entries[0].id && entry.result
                    ? "latest-result"
                    : ""
                }
              >
                {entry.result ? (
                  <ChatMessage role="assistant" text={entry.result}>
                    <ReplyAudio
                      id={"laptop:" + entry.id}
                      text={entry.result}
                      source="laptop"
                    />
                    <Cards cards={entry.cards} />
                    {entry.metrics && (
                      <small className="aira-metrics">
                        {entry.metrics.agent_ms} ms · {entry.metrics.groq_calls}{" "}
                        Groq calls
                      </small>
                    )}
                  </ChatMessage>
                ) : (
                  <div className="aira-live-task">
                    <Orb preview small />
                    <div>
                      <span>Aira is working...</span>
                      {entry.steps.map((step, i) => (
                        <p key={i}>{step}</p>
                      ))}
                      <button
                        className="cancel-task"
                        onClick={() =>
                          void safely(() => link.send({ type: "cmd.cancel" }))
                        }
                      >
                        <Square size={11} />
                        Cancel task
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))
        ) : (
          <div className="aira-empty-chat">
            <p>Ask AI a question</p>
            <small>Your conversation will appear here.</small>
          </div>
        )}
      </div>
      <form
        className="aira-chat-composer"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <button
          type="button"
          aria-label="Browse laptop files"
          onClick={onFiles}
        >
          <Paperclip size={21} strokeWidth={1.4} />
        </button>
        <input
          aria-label="Type a command"
          placeholder="Ask AI a question"
          maxLength={4000}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <button
          type={text ? "submit" : "button"}
          aria-label={text ? "Send command" : "Start voice command"}
          onClick={text ? undefined : onMic}
        >
          {text ? <Send size={21} /> : <Mic size={23} strokeWidth={1.6} />}
        </button>
      </form>
      {state.paused && (
        <p className="chat-paused-note">
          Execution paused. Resume locally on your laptop.
        </p>
      )}
    </>
  );
}

function ReferencePreview({ exit }: { exit: () => void }) {
  const [mode, setMode] = useState<"all" | View | "play">("all");
  const [elapsed, setElapsed] = useState(0);
  const scale = useFit();
  const reduced = useReducedMotion();
  useEffect(() => {
    if (mode !== "play") return;
    let frame: number;
    const start = performance.now();
    let previous = "";
    const animate = (now: number) => {
      const seconds = ((now - start) / 1000) % 10.282;
      const phase =
        seconds < 0.35 || seconds > 9.85
          ? "all"
          : seconds < 3.55
            ? "home"
            : seconds < 7.2
              ? "voice"
              : "chat";
      const revealed =
        seconds < 7.65
          ? 0
          : seconds < 8
            ? 1
            : seconds < 8.55
              ? 2
              : seconds < 9.1
                ? 3
                : 4;
      const key = `${phase}-${revealed}`;
      // Framer Motion animates the camera; React only updates at scene/message boundaries.
      if (key !== previous) {
        previous = key;
        setElapsed(seconds);
      }
      frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [mode]);
  const scene =
    mode === "play"
      ? elapsed < 0.35 || elapsed > 9.85
        ? "all"
        : elapsed < 3.55
          ? "home"
          : elapsed < 7.2
            ? "voice"
            : "chat"
      : mode;
  const count =
    mode === "play"
      ? elapsed < 7.65
        ? 0
        : elapsed < 8.0
          ? 1
          : elapsed < 8.55
            ? 2
            : elapsed < 9.1
              ? 3
              : 4
      : 4;
  return (
    <div className="reference-preview">
      <div className="reference-toolbar">
        <span>Reference preview</span>
        <div>
          {(["all", "home", "voice", "chat", "play"] as const).map((item) => (
            <button
              key={item}
              className={mode === item ? "selected" : ""}
              onClick={() => {
                setMode(item);
                setElapsed(0);
              }}
            >
              {item === "all" ? (
                <LayoutGrid size={13} />
              ) : item === "play" ? (
                <Play size={13} />
              ) : null}
              {item === "all"
                ? "All screens"
                : item === "play"
                  ? "Play video layout"
                  : item.charAt(0).toUpperCase() + item.slice(1)}
            </button>
          ))}
        </div>
        <button onClick={exit}>
          <X size={14} />
          Live assistant
        </button>
      </div>
      <div
        className="reference-stage"
        style={{ transform: `translate(-50%,-50%) scale(${scale})` }}
      >
        <div className={`reference-composition reference-${scene}`}>
          {(["home", "voice", "chat"] as const).map((screen, index) => {
            const visible = scene === "all" || scene === screen;
            return (
              <motion.div
                key={screen}
                className={`reference-phone reference-${screen}-phone`}
                aria-hidden={!visible}
                style={{
                  left: 0,
                  top: 0,
                  pointerEvents: visible ? "auto" : "none",
                }}
                initial={false}
                animate={{
                  x:
                    scene === "all"
                      ? [120, 666, 1212][index]
                      : screen === scene
                        ? 614
                        : index < ["home", "voice", "chat"].indexOf(scene)
                          ? -500
                          : 1900,
                  y: scene === "all" ? 180 : 65,
                  scale: scene === "all" ? 1.16 : 1.425,
                  opacity: visible ? 1 : 0,
                }}
                transition={{
                  duration: reduced ? 0 : 0.55,
                  ease: [0.22, 1, 0.36, 1],
                }}
              >
                <PhoneFrame screen={screen}>
                  {screen === "home" ? (
                    <>
                      <Header preview />
                      <HomeContent preview />
                    </>
                  ) : screen === "voice" ? (
                    <VoiceContent preview />
                  ) : (
                    <ReferenceChat count={scene === "all" ? 4 : count} />
                  )}
                </PhoneFrame>
              </motion.div>
            );
          })}
        </div>
      </div>
      <p className="reference-disclaimer">
        The conversation and model name reproduce the video. No tasks are
        executed in this preview.
      </p>
    </div>
  );
}

export default function App() {
  const state = useStore();
  const account = useCloud((s) => s.user);
  const [view, setView] = useState<View>("home");
  const [text, setText] = useState("");
  const [seed] = useState(consumePairingInvite);
  const [invite, setInvite] = useState<PairingInvite | undefined>(seed.invite);
  const [inviteError, setInviteError] = useState(seed.error);
  const [landing, setLanding] = useState(
    () =>
      !new URLSearchParams(location.search).has("app") &&
      !new URLSearchParams(location.search).has("showcase") &&
      !seed.invite &&
      !seed.error,
  );
  const [pairing, setPairing] = useState(!!seed.invite || !!seed.error);
  const [panic, setPanic] = useState(false);
  const [menu, setMenu] = useState(false);
  const [showcase, setShowcase] = useState(() =>
    new URLSearchParams(location.search).has("showcase"),
  );
  const [install, setInstall] = useState<any>(null);
  const reduced = useReducedMotion();
  const lastResult = useRef("");
  useEffect(() => {
    void hydrate().catch((e) => toast(e.message));
    void refreshCloud();
    const prompt = (event: Event) => {
      event.preventDefault();
      setInstall(event);
    };
    window.addEventListener("beforeinstallprompt", prompt);
    if ("serviceWorker" in navigator && import.meta.env.PROD)
      void navigator.serviceWorker.register("/sw.js");
    return () => {
      window.removeEventListener("beforeinstallprompt", prompt);
      link.stop();
      voice.stop(true);
      replySpeaker.stop();
    };
  }, []);
  useEffect(() => {
    if (!state.hydrated) return;
    if (landing || showcase) {
      link.stop();
      voice.stop(true);
      return;
    }
    if (invite) return;
    if (["cloud", "account"].includes(state.page) && !state.devices.length)
      return;
    if (!useStore.getState().online)
      void link.connect().catch((error) => toast(error.message));
    return () => {
      link.stop();
      voice.stop(true);
    };
  }, [state.hydrated, landing, showcase, invite]);
  useEffect(() => {
    const route = () => {
      const params = new URLSearchParams(location.search);
      if (useStore.getState().active && !params.has("app")) {
        history.replaceState({}, "", location.pathname + "?app=1");
        toast("Finish or cancel the active task before leaving the assistant.");
        return;
      }
      if (!params.has("app") && !params.has("showcase")) {
        setPairing(false);
        setInvite(undefined);
        setInviteError(undefined);
        useStore.setState({ pair: null });
      }
      setLanding(!params.has("app") && !params.has("showcase"));
      setShowcase(params.has("showcase"));
      const page = params.get("page") || "home";
      if (
        [
          "home",
          "cloud",
          "account",
          "workspace",
          "history",
          "settings",
          "devices",
          "help",
        ].includes(page)
      )
        useStore.setState({ page });
    };
    route();
    window.addEventListener("popstate", route);
    return () => window.removeEventListener("popstate", route);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = state.prefs.theme;
  }, [state.prefs.theme]);
  useEffect(() => {
    const latest = state.entries[0];
    if (latest?.result && latest.id !== lastResult.current) {
      lastResult.current = latest.id;
      setView("chat");
    }
  }, [state.entries]);
  useEffect(() => {
    if (!(pairing || panic || menu || state.approval)) return;
    const previous = document.activeElement as HTMLElement | null;
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusable = () =>
      Array.from(
        dialog?.querySelectorAll<HTMLElement>(
          "button:not(:disabled), input:not(:disabled), select, a[href]",
        ) || [],
      ).filter((el) => el.getClientRects().length);
    focusable()[0]?.focus();
    const key = (event: KeyboardEvent) => {
      if (event.key === "Tab") {
        const elements = focusable(),
          first = elements[0],
          last = elements.at(-1);
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
      if (event.key === "Escape") {
        if (state.approval)
          void safely(async () => {
            await link.send({
              type: "cmd.confirm_response",
              task_id: state.approval.task_id,
              approval_id: state.approval.approval_id,
              approved: false,
            });
            useStore.setState({ approval: null, orb: "executing" });
          });
        else {
          setMenu(false);
          setPairing(false);
          setInvite(undefined);
          setInviteError(undefined);
          setPanic(false);
          useStore.setState({ pair: null });
        }
      }
    };
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", key);
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, [pairing, panic, menu, !!state.approval]);
  const navigate = (page: string) => {
    history.pushState(
      {},
      "",
      location.pathname + "?app=1" + (page === "home" ? "" : "&page=" + page),
    );
    setLanding(false);
    setShowcase(false);
    setMenu(false);
    state.update({ page });
    if (page === "home") setView("home");
  };
  const add = () => {
    if (landing) navigate("home");
    setInvite(undefined);
    setInviteError(undefined);
    setMenu(false);
    setPairing(true);
    state.update({ pair: null, error: "" });
  };
  const submit = () =>
    void safely(async () => {
      if (!text.trim()) return;
      await link.command(text.trim());
      setText("");
      setView("chat");
    });
  const onMic = () => {
    setView("voice");
    if (state.online) void voice.start();
    else toast("Pair and connect a laptop to use voice control.");
  };
  const onFiles = () =>
    void safely(async () => {
      await link.command("show recent files");
      setView("chat");
    });
  const close = () => {
    voice.stop(true);
    replySpeaker.stop();
    setView("home");
  };
  const device = state.devices.find((d) => d.id === state.selected);
  const screen = state.page === "home" ? view : "utility";
  return (
    <div
      className="app-shell aira-app"
      data-screen={landing ? "landing" : screen}
    >
      {showcase ? (
        <ReferencePreview exit={() => navigate("home")} />
      ) : landing ? (
        <Landing
          onOpen={(prompt) => {
            navigate("cloud");
            useCloud.setState({
              draft: prompt || "",
              mode: /research/i.test(prompt || "") ? "research" : "chat",
            });
          }}
          onPair={add}
          onHistory={() => navigate("history")}
          onAccount={() => navigate("account")}
          onHelp={() => navigate("help")}
        />
      ) : (
        <>
          <div className="live-stage">
            <div className="live-canvas">
              <PhoneFrame screen={screen}>
                <main className="phone-main">
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={`${state.page}-${state.page === "home" ? view : "utility"}`}
                      className={`aira-view aira-view-${screen}`}
                      initial={
                        reduced
                          ? false
                          : { opacity: 0, y: 8, filter: "blur(3px)" }
                      }
                      animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                      exit={reduced ? undefined : { opacity: 0, y: -5 }}
                      transition={{ duration: reduced ? 0 : 0.22 }}
                    >
                      {state.page === "home" ? (
                        view === "home" ? (
                          <>
                            <Header
                              onMenu={() => setMenu(true)}
                              onHistory={() => navigate("history")}
                            />
                            <div className="assistant-home-content">
                              <div className="assistant-mode-link">
                                <button
                                  className="button ghost"
                                  onClick={() => navigate("cloud")}
                                >
                                  Open cloud assistant
                                </button>
                                <button
                                  className="button ghost"
                                  onClick={() => navigate("workspace")}
                                >
                                  Files & console
                                </button>
                                <button
                                  className="button ghost"
                                  onClick={() => navigate("account")}
                                >
                                  {account ? "My account" : "Sign in"}
                                </button>
                              </div>
                              <HomeContent
                                text={text}
                                setText={setText}
                                submit={submit}
                                onMic={onMic}
                                onFiles={onFiles}
                                onModel={() => navigate("settings")}
                                onSuggestion={setText}
                              />
                              <SiteFooter />
                            </div>
                          </>
                        ) : view === "voice" ? (
                          <VoiceContent
                            onClose={close}
                            onMic={onMic}
                            onCancel={() => {
                              voice.stop(true);
                              if (state.active)
                                void safely(() =>
                                  link.send({ type: "cmd.cancel" }),
                                );
                            }}
                            onSend={() =>
                              voice.active
                                ? voice.stop()
                                : text.trim()
                                  ? submit()
                                  : onMic()
                            }
                            transcript={
                              state.orb === "listening"
                                ? state.toast
                                : text || state.entries[0]?.text
                            }
                          />
                        ) : (
                          <LiveChat
                            entries={state.entries}
                            text={text}
                            setText={setText}
                            submit={submit}
                            onClose={close}
                            onMic={onMic}
                            onFiles={onFiles}
                          />
                        )
                      ) : (
                        <div className="aira-utility">
                          <div className="utility-nav">
                            <button
                              aria-label="Back to assistant"
                              onClick={() => navigate("home")}
                            >
                              <ArrowLeft size={20} />
                            </button>
                            <span>JARVIS Link</span>
                            <button
                              aria-label="Open navigation"
                              onClick={() => setMenu(true)}
                            >
                              <List size={20} />
                            </button>
                          </div>
                          {state.page === "account" ? (
                            <Suspense
                              fallback={
                                <div className="settings-skeleton">
                                  <div />
                                </div>
                              }
                            >
                              <AccountScreen
                                onPair={add}
                                onAssistant={() => navigate("cloud")}
                                onWorkspace={() => navigate("workspace")}
                              />
                            </Suspense>
                          ) : state.page === "cloud" ? (
                            <Suspense
                              fallback={
                                <div className="settings-skeleton">
                                  <div />
                                </div>
                              }
                            >
                              <CloudScreen
                                onSettings={() => navigate("account")}
                                onLaptop={() => navigate("workspace")}
                              />
                            </Suspense>
                          ) : state.page === "workspace" ? (
                            <Suspense
                              fallback={
                                <div className="settings-skeleton">
                                  <div />
                                </div>
                              }
                            >
                              <WorkspaceScreen
                                onPair={add}
                                onSettings={() => navigate("account")}
                              />
                            </Suspense>
                          ) : state.page === "devices" ? (
                            <Devices
                              add={add}
                              onWorkspace={() => navigate("workspace")}
                            />
                          ) : state.page === "history" ? (
                            <HistoryScreen />
                          ) : state.page === "help" ? (
                            <Suspense
                              fallback={
                                <div className="settings-skeleton">
                                  <div />
                                </div>
                              }
                            >
                              <HelpScreen
                                onAssistant={() => navigate("cloud")}
                                onPair={add}
                                onHistory={() => navigate("history")}
                                onSettings={() => navigate("settings")}
                                onWorkspace={() => navigate("workspace")}
                              />
                            </Suspense>
                          ) : (
                            <Suspense
                              fallback={
                                <div className="settings-skeleton">
                                  <div />
                                  <div />
                                </div>
                              }
                            >
                              <SettingsScreen
                                onWorkspace={() => navigate("workspace")}
                                onPrompt={(prompt) => {
                                  setText(prompt);
                                  navigate("home");
                                }}
                              />
                            </Suspense>
                          )}
                          <SiteFooter />
                        </div>
                      )}
                    </motion.div>
                  </AnimatePresence>
                </main>
                {menu && (
                  <div
                    className="aira-menu-backdrop"
                    onClick={() => setMenu(false)}
                  >
                    <section
                      className="aira-menu"
                      role="dialog"
                      aria-modal="true"
                      aria-label="Navigation"
                      onClick={(event) => event.stopPropagation()}
                    >
                      <div className="aira-menu-title">
                        <RoobiniumMark />
                        <span>JARVIS Link</span>
                        <button
                          aria-label="Close navigation"
                          onClick={() => setMenu(false)}
                        >
                          <X size={18} />
                        </button>
                      </div>
                      <div className="menu-connection">
                        <i
                          className={`status-dot ${state.online ? "online" : ""}`}
                        />
                        <span>
                          {device?.name || "No laptop connected"}
                          <small>
                            {state.online
                              ? `Connected · ${state.latency || "—"} ms`
                              : state.relayOnline
                                ? "Relay online · laptop offline"
                                : "Relay offline"}
                          </small>
                        </span>
                      </div>
                      <nav>
                        {[
                          {
                            id: "cloud",
                            label: "Cloud assistant",
                            icon: LayoutGrid,
                          },
                          {
                            id: "home",
                            label: "Laptop controls",
                            icon: Laptop,
                          },
                          {
                            id: "workspace",
                            label: "Laptop workspace",
                            icon: Laptop,
                          },
                          { id: "devices", label: "Devices", icon: Laptop },
                          { id: "history", label: "History", icon: History },
                          {
                            id: "account",
                            label: "Account & AI",
                            icon: Settings,
                          },
                          { id: "settings", label: "Settings", icon: Settings },
                          { id: "help", label: "Help", icon: CircleHelp },
                        ].map(({ id, label, icon: Icon }) => (
                          <button key={id} onClick={() => navigate(id)}>
                            <Icon size={18} />
                            {label}
                          </button>
                        ))}
                        <button onClick={add}>
                          <Plus size={18} />
                          Pair a device
                        </button>
                        <button
                          onClick={() => {
                            if (state.active) {
                              toast(
                                "Finish or cancel the active task before leaving the assistant.",
                              );
                              return;
                            }
                            voice.stop(true);
                            setMenu(false);
                            history.pushState({}, "", location.pathname);
                            setLanding(true);
                          }}
                        >
                          <LayoutGrid size={18} />
                          About JARVIS Link
                        </button>
                        <button
                          onClick={() => {
                            if (state.active) {
                              toast(
                                "Finish or cancel the active task before previewing.",
                              );
                              return;
                            }
                            voice.stop(true);
                            setMenu(false);
                            setShowcase(true);
                          }}
                        >
                          <Play size={18} />
                          View video reference
                        </button>
                        {install && (
                          <button onClick={() => void install.prompt()}>
                            <Plus size={18} />
                            Install JARVIS Link
                          </button>
                        )}
                        <button
                          className="menu-panic"
                          onClick={() => {
                            setMenu(false);
                            setPanic(true);
                          }}
                        >
                          <Power size={18} />
                          Emergency stop
                        </button>
                      </nav>
                      <p>
                        <ShieldCheck size={13} />
                        Laptop controls are end-to-end encrypted
                      </p>
                    </section>
                  </div>
                )}
              </PhoneFrame>
            </div>
          </div>
          <button
            className="safety-launcher"
            aria-label="Emergency stop"
            title="Emergency stop"
            onClick={() => setPanic(true)}
          >
            <Power size={17} />
          </button>
          <div
            className="sr-only connection-stats"
            role="status"
            aria-live="polite"
          >
            {state.online ? "Connected" : "Laptop offline"}.{" "}
            <span className="orb-state">
              {state.paused ? "EXECUTION PAUSED" : state.orb.toUpperCase()}
            </span>
          </div>
        </>
      )}
      {pairing && (
        <Pairing
          initialInvite={invite}
          initialError={inviteError}
          close={() => {
            setPairing(false);
            setInvite(undefined);
            setInviteError(undefined);
          }}
        />
      )}
      <Confirm />
      {panic && (
        <div className="modal-backdrop">
          <section
            className="panic-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="panic-title"
          >
            <div className="panic-symbol">
              <Power size={30} />
            </div>
            <h2 id="panic-title">Stop all execution?</h2>
            <p>
              This pauses all tools on your connected laptop and cancels the
              active task. Resume locally with <code>jarvis resume</code>.
            </p>
            {!state.online && (
              <p className="error-text">
                Laptop offline. Stop delivery cannot be confirmed. Run{" "}
                <code>jarvis panic</code> locally.
              </p>
            )}
            <button
              className="button danger full"
              disabled={!state.online}
              onClick={() =>
                void safely(async () => {
                  voice.stop(true);
                  await link.send({ type: "panic" });
                  setPanic(false);
                  toast("Stop sent. Waiting for laptop acknowledgement.");
                })
              }
            >
              Stop execution
            </button>
            <button
              className="button ghost full"
              onClick={() => setPanic(false)}
            >
              Cancel
            </button>
          </section>
        </div>
      )}
      <AnimatePresence>
        {state.toast && !showcase && !landing && (
          <motion.div
            className="toast"
            role="status"
            initial={reduced ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? undefined : { opacity: 0 }}
          >
            <span>{state.toast}</span>
            <button
              aria-label="Dismiss notification"
              onClick={() => state.update({ toast: "" })}
            >
              <X size={16} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
