import { useEffect, useRef, useState } from "react";
import {
  Laptop,
  Folder,
  FileText,
  ScanLine,
  Download,
  Sparkles,
  Settings,
  Terminal,
  Search,
  RefreshCw,
  Send,
  Square,
  ShieldCheck,
  Check,
  Copy,
} from "lucide-react";
import { useStore } from "../store";
import { useCloud } from "../lib/cloud";
import {
  connectLaptopAI,
  consoleAction,
  downloadSetup,
  runLaptopAction,
  type LocalAction,
} from "../lib/laptop";
import { link, safely, toast } from "../lib/link";
import { ReplyAudio } from "../components/ReplyAudio";
import { Cards } from "../components/Cards";

type Item = { name: string; path: string; kind?: string };
export default function LaptopWorkspace({
  onPair,
  onSettings,
}: {
  onPair: () => void;
  onSettings: () => void;
}) {
  const state = useStore(),
    cloud = useCloud();
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [error, setError] = useState("");
  const [tab, setTab] = useState<"files" | "console">("files"),
    [root, setRoot] = useState(""),
    [query, setQuery] = useState(""),
    [command, setCommand] = useState("");
  const [request, setRequest] = useState(""),
    [items, setItems] = useState<Item[]>([]),
    [trail, setTrail] = useState<{ name: string; path: string }[]>([]),
    [listing, setListing] = useState(false),
    [loaded, setLoaded] = useState(false);
  const [copied, setCopied] = useState(false),
    previousPeer = useRef(state.selected);
  const entry = state.entries.find((e) => e.id === request);
  const disabled =
    !state.online ||
    !!state.active ||
    state.paused ||
    state.workspaceVersion < 1;
  useEffect(() => {
    if (state.online)
      void safely(() => link.send({ type: "settings.request" }));
  }, [state.online, state.selected]);
  useEffect(() => {
    if (previousPeer.current !== state.selected || !state.online) {
      setItems([]);
      setLoaded(false);
      setRoot("");
      setTrail([]);
      setRequest("");
      previousPeer.current = state.selected;
    }
  }, [state.selected, state.online]);
  useEffect(() => {
    if (!root && state.roots.length && state.online) setRoot(state.roots[0]);
  }, [root, state.roots, state.online]);
  useEffect(() => {
    if (!listing || !entry?.result) return;
    if (entry.ok) {
      setItems(entry.cards?.find((c) => c.type === "files")?.items || []);
      setLoaded(true);
    }
    setListing(false);
  }, [entry, listing]);
  const run = async (label: string, action: LocalAction, isListing = false) => {
    setError("");
    setRequest("");
    setListing(isListing);
    if (isListing) {
      setItems([]);
      setLoaded(false);
    }
    try {
      const id = await runLaptopAction(label, action);
      setRequest(id);
    } catch (e) {
      setListing(false);
      setError(e instanceof Error ? e.message : "Action failed.");
    }
  };
  const browse = (path: string, nextTrail = [{ name: path, path }]) => {
    setTrail(nextTrail);
    void run(
      `List folder: ${path}`,
      { name: "list_folder", arguments: { path } },
      true,
    );
  };
  const profileCommand = 'jarvis setup --profile "jarvis-laptop-setup.json"';
  return (
    <div className="page-content workspace-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">YOUR LAPTOP, WITHIN REACH</span>
          <h1>Laptop workspace</h1>
          <p>Connect once. Browse your files. Put your laptop to work.</p>
        </div>
        <Laptop size={32} />
      </div>
      <section
        className="workspace-setup panel"
        aria-label="Laptop connection steps"
      >
        <div className="workspace-setup-intro">
          <ShieldCheck size={22} />
          <div>
            <h2>No terminal API key setup.</h2>
            <p>
              Basic file access works without Groq. For AI tasks, reuse the key
              you saved on this website.
            </p>
          </div>
        </div>
        <div className="workspace-steps">
          <div>
            <Download size={20} />
            <h3>Prepare your laptop</h3>
            <p>
              Install the JARVIS agent supplied with this project once. Open
              this website on the laptop, download its setup profile, and run
              the command below from the download folder. Choose allowed folders
              locally; pairing starts automatically.
            </p>
            <button
              className="button outline"
              onClick={() => void safely(async () => downloadSetup())}
            >
              Download laptop setup
            </button>
          </div>
          <div>
            <ScanLine size={20} />
            <h3>Pair your devices</h3>
            <p>
              Scan the laptop QR with your phone, review the invitation, and
              compare the four digits on both screens. Keep the agent running.
            </p>
            <button className="button outline" onClick={onPair}>
              {state.online ? "Pair another device" : "Pair laptop"}
            </button>
            <span className="workspace-step-state">
              {state.online
                ? "Laptop connected"
                : "Waiting for a paired laptop"}
            </span>
          </div>
          <div>
            <Sparkles size={20} />
            <h3>Enable AI when you need it</h3>
            <p>
              Save your Groq key in AI connection, then let the website
              configure the paired agent with a revocable token. The key stays
              on the backend.
            </p>
            {!cloud.user?.configured ? (
              <button className="button outline" onClick={onSettings}>
                Set up AI connection
              </button>
            ) : (
              <button
                className="button primary"
                disabled={disabled || busy}
                onClick={() => {
                  setBusy(true);
                  setError("");
                  setMessage("");
                  void connectLaptopAI()
                    .then(() =>
                      setMessage(
                        "Your laptop confirmed AI setup. You can use its AI features now.",
                      ),
                    )
                    .catch((e) => setError(e.message))
                    .finally(() => setBusy(false));
                }}
              >
                {busy
                  ? "Waiting for laptop…"
                  : state.groq?.cloud
                    ? "Renew laptop AI"
                    : "Configure laptop AI"}
              </button>
            )}
            <span className="workspace-step-state">
              {state.groq?.cloud
                ? "Cloud AI configured"
                : cloud.user?.configured
                  ? "Website key saved"
                  : "AI is optional for browsing"}
            </span>
          </div>
        </div>
        <div className="workspace-setup-command">
          <code>{profileCommand}</code>
          <button
            className="icon-button"
            aria-label="Copy laptop setup command"
            onClick={() =>
              void navigator.clipboard
                .writeText(profileCommand)
                .then(() => {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                })
                .catch(() => toast("Select and copy the command."))
            }
          >
            {copied ? <Check size={17} /> : <Copy size={17} />}
          </button>
        </div>
        <p className="muted">
          A hosted website cannot install or start software on your laptop by
          itself. The profile contains website addresses only; it contains no
          key, token, or folder permissions.
        </p>
        {message && (
          <p className="cloud-notice" role="status">
            {message}
          </p>
        )}
      </section>
      {state.online && state.workspaceVersion < 1 && (
        <p className="cloud-notice" role="status">
          Update and restart your laptop agent to enable the file browser,
          console, and confirmed AI setup.
        </p>
      )}
      <div className="workspace-bar">
        <div className="segmented" aria-label="Laptop workspace view">
          <button
            aria-pressed={tab === "files"}
            onClick={() => setTab("files")}
          >
            <Folder size={16} />
            Files
          </button>
          <button
            aria-pressed={tab === "console"}
            onClick={() => setTab("console")}
          >
            <Terminal size={16} />
            Laptop console
          </button>
        </div>
        <span className="workspace-connection">
          {state.online
            ? state.devices.find((d) => d.id === state.selected)?.name ||
              "Connected laptop"
            : "Laptop offline"}
        </span>
      </div>
      {!state.online && (
        <div className="workspace-offline">
          <Laptop size={25} />
          <p>
            Pair your laptop and keep its agent running to access files and
            controls.
          </p>
          <button className="button outline" onClick={onPair}>
            Open pairing
          </button>
        </div>
      )}
      {tab === "files" ? (
        <section
          className="workspace-files panel"
          aria-label="Laptop file browser"
        >
          <div className="workspace-file-toolbar">
            <label>
              <span>Allowed folder</span>
              <select
                aria-label="Allowed laptop folder"
                disabled={disabled || !state.roots.length}
                value={root}
                onChange={(e) => {
                  setRoot(e.target.value);
                  setItems([]);
                  setLoaded(false);
                  setTrail([]);
                }}
              >
                {!state.roots.length && (
                  <option value="">Connect to load folders</option>
                )}
                {state.roots.map((path) => (
                  <option key={path} value={path}>
                    {path}
                  </option>
                ))}
              </select>
            </label>
            <button
              className="button outline"
              disabled={disabled || !root}
              onClick={() => browse(root)}
            >
              <Folder size={17} />
              Browse folder
            </button>
            <button
              className="button ghost"
              disabled={disabled}
              onClick={() =>
                void run(
                  "Show recent files",
                  { name: "recent_files", arguments: {} },
                  true,
                )
              }
            >
              Recent files
            </button>
          </div>
          <form
            className="workspace-search"
            onSubmit={(e) => {
              e.preventDefault();
              setTrail([]);
              void run(
                `Find files: ${query}`,
                { name: "search_files", arguments: { query } },
                true,
              );
            }}
          >
            <label className="search-field">
              <Search size={17} />
              <input
                aria-label="Find laptop files"
                placeholder="Find a file by name…"
                maxLength={100}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                disabled={!state.online}
              />
            </label>
            <button
              className="button outline"
              disabled={disabled || !query.trim()}
            >
              Search files
            </button>
          </form>
          {!!trail.length && (
            <nav
              className="workspace-breadcrumbs"
              aria-label="Laptop folder path"
            >
              {trail.map((item, i) => (
                <button
                  key={item.path}
                  disabled={disabled}
                  onClick={() => browse(item.path, trail.slice(0, i + 1))}
                >
                  {item.name}
                </button>
              ))}
              <button
                className="icon-button"
                aria-label="Refresh current laptop folder"
                disabled={disabled}
                onClick={() => browse(trail.at(-1)!.path, trail)}
              >
                <RefreshCw size={15} />
              </button>
            </nav>
          )}
          <div className="workspace-file-list" aria-busy={listing}>
            {items.map((item) => (
              <div className="workspace-file-row" key={item.path}>
                <span className="workspace-file-icon">
                  {item.kind === "folder" ? (
                    <Folder size={22} />
                  ) : (
                    <FileText size={22} />
                  )}
                </span>
                <button
                  className="workspace-file-name"
                  disabled={disabled}
                  onClick={() =>
                    item.kind === "folder"
                      ? browse(item.path, [
                          ...trail,
                          { name: item.name, path: item.path },
                        ])
                      : void run(`Inspect file: ${item.path}`, {
                          name: "file_info",
                          arguments: { path: item.path },
                        })
                  }
                >
                  <strong>{item.name}</strong>
                  <small>{item.path}</small>
                </button>
                <div className="workspace-file-actions">
                  {item.kind !== "folder" &&
                    /\.(txt|md|csv|json|log|pdf|docx)$/i.test(item.name) && (
                      <button
                        className="button ghost"
                        aria-label={`Read ${item.name}`}
                        disabled={disabled}
                        onClick={() =>
                          void run(`Read file: ${item.path}`, {
                            name: /\.pdf$/i.test(item.name)
                              ? "read_pdf"
                              : /\.docx$/i.test(item.name)
                                ? "read_docx"
                                : "read_text",
                            arguments: { path: item.path },
                          })
                        }
                      >
                        Read
                      </button>
                    )}
                  <button
                    className="button ghost"
                    aria-label={`Open ${item.name} on laptop`}
                    disabled={disabled}
                    onClick={() =>
                      void run(`Open on laptop: ${item.path}`, {
                        name: "open_file",
                        arguments: { path: item.path },
                      })
                    }
                  >
                    Open on laptop
                  </button>
                </div>
              </div>
            ))}
          </div>
          {!items.length && (
            <div className="workspace-empty">
              <Folder size={28} />
              <h3>
                {listing
                  ? "Loading your files…"
                  : loaded
                    ? "No matching items."
                    : "Your folders, on your terms."}
              </h3>
              <p>
                {loaded
                  ? "Choose another folder or try another search."
                  : "Choose an allowed folder and select Browse folder. File content travels over your encrypted device connection."}
              </p>
            </div>
          )}
          {entry?.result && (
            <div className="workspace-result" role="status">
              <p>{entry.result}</p>
              <ReplyAudio
                id={"laptop:" + entry.id}
                text={entry.result}
                source="laptop"
              />
              <Cards cards={entry.cards?.filter((c) => c.type !== "files")} />
            </div>
          )}
          <p className="muted">
            Reading documents and file names can trigger an approval for
            subsequent actions. Folder access is chosen on the laptop. “Open on
            laptop” opens its local app; files are not downloaded to the phone.
          </p>
        </section>
      ) : (
        <section
          className="workspace-console panel"
          aria-label="Laptop command console"
        >
          <div className="workspace-console-title">
            <Terminal size={19} />
            <div>
              <h2>Laptop console</h2>
              <p>
                Built-in commands, sent to your paired laptop. No Groq key is
                needed.
              </p>
            </div>
          </div>
          <div className="workspace-quick">
            {[
              "status",
              "recent",
              "volume 30",
              "pause",
              "calculate (25 + 15) * 3",
            ].map((line) => (
              <button
                key={line}
                disabled={disabled}
                onClick={() => setCommand(line)}
              >
                {line}
              </button>
            ))}
          </div>
          <div
            className="workspace-console-output"
            role="log"
            aria-label="Laptop console output"
          >
            {state.entries
              .filter((e) => e.device === state.selected)
              .slice(0, 8)
              .reverse()
              .map((e) => (
                <div key={e.id}>
                  <strong>› {e.text}</strong>
                  <p>{e.result || e.steps.at(-1) || "Waiting for laptop…"}</p>
                </div>
              ))}
            {!state.entries.some((e) => e.device === state.selected) && (
              <p>
                Try status to check your laptop. Use list PATH, read PATH, info
                PATH, open PATH, find NAME, calculate EXPRESSION, volume 0–100,
                brightness 0–100, pause, or next.
              </p>
            )}
          </div>
          <form
            className="workspace-console-form"
            onSubmit={(e) => {
              e.preventDefault();
              try {
                const action = consoleAction(command);
                void run(command, action);
                setCommand("");
              } catch (e) {
                setError(
                  e instanceof Error
                    ? e.message
                    : "Choose a supported command.",
                );
              }
            }}
          >
            <label className="sr-only" htmlFor="laptop-command">
              Laptop console command
            </label>
            <span aria-hidden="true">›</span>
            <input
              id="laptop-command"
              autoComplete="off"
              spellCheck={false}
              placeholder="status"
              maxLength={4000}
              value={command}
              onChange={(e) => setCommand(e.target.value)}
              disabled={!state.online}
            />
            <button
              className="button primary"
              disabled={disabled || !command.trim()}
            >
              <Send size={16} />
              Run
            </button>
          </form>
          <p className="muted">
            This console supports the commands above. Shell commands,
            installers, scripts, and system configuration commands are
            unavailable here. For natural-language tasks, use Laptop controls
            with AI connected.
          </p>
        </section>
      )}
      {state.active && (
        <div className="workspace-running" role="status">
          <span>
            {state.approval
              ? "Review the approval to continue."
              : "Laptop task in progress…"}
          </span>
          <button
            className="button outline"
            onClick={() => void safely(() => link.send({ type: "cmd.cancel" }))}
          >
            <Square size={14} />
            Cancel task
          </button>
        </div>
      )}
      {error && (
        <p className="cloud-error" role="alert">
          {error}
        </p>
      )}
      <button className="button ghost" onClick={onSettings}>
        <Settings size={16} />
        AI connection & preferences
      </button>
    </div>
  );
}
