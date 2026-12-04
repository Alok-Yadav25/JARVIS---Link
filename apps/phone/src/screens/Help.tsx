import { useMemo, useState } from "react";
import {
  BookOpen,
  ScanLine,
  Mic,
  ShieldCheck,
  History,
  Sparkles,
  Search,
  Check,
  Copy,
  Laptop,
  CircleHelp,
  X,
} from "lucide-react";

type HelpProps = {
  onAssistant: () => void;
  onPair: () => void;
  onHistory: () => void;
  onSettings: () => void;
  onWorkspace: () => void;
};
const topics = [
  { id: "start", label: "Start here", icon: BookOpen },
  { id: "pair", label: "Pair your phone", icon: ScanLine },
  { id: "workspace", label: "Files & laptop setup", icon: Laptop },
  { id: "commands", label: "Voice & commands", icon: Mic },
  { id: "safety", label: "Approvals & stop", icon: ShieldCheck },
  { id: "history", label: "History & privacy", icon: History },
  { id: "groq", label: "Groq & settings", icon: Sparkles },
  { id: "answers", label: "Quick answers", icon: CircleHelp },
];
const questions = [
  {
    question: "Why does my laptop show offline?",
    answer:
      "Keep your laptop awake, connected to the internet, and running its installed agent. After the first pairing, start the agent with jarvis run. Confirm that the agent is configured for the relay used by your published website. Opening the website does not start the laptop agent.",
  },
  {
    question: "What should I do when the relay is unavailable?",
    answer:
      "Check your internet connection and try Save & reconnect in Settings. A hosted relay may be waking up or restarting, so allow it time to reconnect. Confirm the secure relay address supplied with your deployment; contact the person managing that deployment if it remains unavailable.",
  },
  {
    question: "Why has my QR code expired?",
    answer:
      "Pairing invitations last 120 seconds and can be claimed once. Run jarvis pair again on your laptop to generate a fresh QR, then scan and finish the comparison promptly.",
  },
  {
    question: "What if the comparison numbers do not match?",
    answer:
      "Cancel pairing on both devices. Generate a fresh invitation and scan again. Approve only when both screens show the same four-digit number.",
  },
  {
    question: "Why is my microphone not working?",
    answer:
      "Open the published HTTPS website in your phone browser and allow microphone access in that website’s browser permissions. You may need to reload after changing permission. You can always type a request. Supported browser speech recognition may use your browser’s speech service.",
  },
  {
    question: "Why is Groq not responding?",
    answer:
      "Open Settings → AI connection. Sign in and validate your Groq key. Check your Groq quota and model permissions if requests fail. For laptop AI, pair your device and choose Connect laptop AI; renew the connection when its 30-day token expires. Basic laptop fast commands still work without Groq.",
  },
  {
    question: "Can I use mobile data instead of the same Wi-Fi?",
    answer:
      "Yes. Your phone and laptop can use different networks when both can reach the published website and the same relay. The laptop must remain awake with its agent connected.",
  },
  {
    question: "Will I have to pair every time?",
    answer:
      "Normally, no. Use the same browser or installed website shortcut and start the trusted laptop agent. Pair again if you clear browser data, change browsers or devices, or revoke access.",
  },
  {
    question: "What happens if I lose my phone?",
    answer:
      "On your laptop, use jarvis devices to find the trusted phone ID, then jarvis revoke PHONE_ID to remove its access. A revoked phone must complete pairing again before it can control the laptop.",
  },
  {
    question: "Where did my earlier session history go?",
    answer:
      "Session results stay in the current browser tab and disappear after a reload or new session. For the persistent record, connect your laptop, open History, choose Laptop audit, and refresh. The audit database stays on the laptop.",
  },
];
const examples = [
  { text: "System status", note: "Check your connected laptop." },
  {
    text: "Show recent files",
    note: "Find documents in your allowed folders.",
  },
  { text: "Calculate (25 + 15) * 3", note: "Ask for a bounded calculation." },
  {
    text: "Help me summarize a PDF",
    note: "Groq can help choose and summarize a file.",
  },
  {
    text: "Research this topic and include source links",
    note: "Use Groq and the available web tools.",
  },
  {
    text: "Draft a professional follow-up email",
    note: "Get a draft to review; email is not sent automatically.",
  },
];

export default function Help({
  onAssistant,
  onPair,
  onHistory,
  onSettings,
  onWorkspace,
}: HelpProps) {
  const [query, setQuery] = useState(""),
    [copied, setCopied] = useState("");
  const answers = useMemo(
    () =>
      questions.filter((item) =>
        `${item.question} ${item.answer}`
          .toLowerCase()
          .includes(query.toLowerCase().trim()),
      ),
    [query],
  );
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(text);
      setTimeout(() => setCopied(""), 2000);
    } catch {
      setCopied("");
    }
  };
  return (
    <div className="page-content help-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">HELP / HOW TO USE</span>
          <h1>How to use JARVIS Link</h1>
          <p>
            A practical guide to your published website, from your first scan to
            your next useful command.
          </p>
        </div>
      </div>
      <div className="help-intro">
        <div>
          <span className="help-guide-label">
            <BookOpen size={14} />
            Deployed website guide
          </span>
          <h2>
            Your phone. Your laptop.
            <br />
            One simple flow.
          </h2>
          <p>
            Open your published website, sign in, and add your Groq key in
            Settings. Chat, writing, and research work straight from your phone.
            Pair a laptop when you want computer controls.
          </p>
        </div>
        <div className="help-intro-actions">
          <button className="button primary" onClick={onAssistant}>
            Open assistant
          </button>
          <button className="button outline" onClick={onPair}>
            <ScanLine size={16} />
            Pair a device
          </button>
        </div>
      </div>
      <div className="help-layout">
        <aside className="help-contents">
          <nav aria-label="Help topics">
            {topics.map(({ id, label, icon: Icon }) => (
              <a href={`#help-${id}`} key={id}>
                <Icon size={16} />
                {label}
              </a>
            ))}
          </nav>
          <p>Keep this guide handy while connecting your devices.</p>
        </aside>
        <div className="help-sections">
          <section id="help-start" aria-labelledby="help-start-title">
            <div className="help-section-title">
              <BookOpen size={20} />
              <h2 id="help-start-title">Start here</h2>
            </div>
            <p>
              You need the published HTTPS website address, an internet
              connection, and your own Groq API key. The laptop agent is needed
              only for computer controls.
            </p>
            <ol className="help-steps">
              <li>
                <strong>Open your published website on your phone.</strong>
                <p>
                  Use the link supplied with your deployment. Choose Open
                  assistant, or scan the laptop’s pairing QR to arrive directly
                  at the connection screen.
                </p>
              </li>
              <li>
                <strong>Set up your AI connection.</strong>
                <p>
                  Open Menu → Account & AI. Choose Create account, enter your
                  email or username, and create and confirm a password of at
                  least 12 characters. After signing in, enter your Groq key.
                  Choose a model and tap Validate & save key. Save your account
                  password; email recovery is not available.
                </p>
              </li>
              <li>
                <strong>Try a simple request.</strong>
                <p>
                  Open Cloud assistant. Choose Chat & plan, Writing, or Web
                  research, type a request, and press Send. Research uses live
                  web search through Groq and may use additional quota.
                </p>
              </li>
              <li>
                <strong>Return whenever you need it.</strong>
                <p>
                  Open the same published site and sign in to use your saved AI
                  connection. For computer actions, pair your laptop below and
                  keep its agent running with <code>jarvis run</code>.
                </p>
              </li>
            </ol>
            <p>
              Example only: email <code>alok@example.com</code>, password format{" "}
              <code>MyJarvis!2026</code>. Choose your own email and password;
              these are not a pre-made account. After creating an account, use
              those same details under Sign in on your phone. Your saved Groq
              connection will be available there.
            </p>
            <div className="help-note">
              <Laptop size={18} />
              <p>
                The hosted website does not keep a sleeping or disconnected
                laptop available. The laptop agent must remain running for
                commands to execute.
              </p>
            </div>
          </section>
          <section id="help-pair" aria-labelledby="help-pair-title">
            <div className="help-section-title">
              <ScanLine size={20} />
              <h2 id="help-pair-title">Pair your phone</h2>
            </div>
            <p>
              During the agent’s first-time setup, use your deployment’s
              published website address and secure relay address. Choose which
              folders it may access. Once those are saved:
            </p>
            <ol className="help-steps">
              <li>
                <strong>Show the laptop’s QR.</strong>
                <p>
                  Start pairing mode in the installed laptop agent with{" "}
                  <code>jarvis pair</code>. A QR page opens on the laptop.
                </p>
              </li>
              <li>
                <strong>Scan with your phone camera.</strong>
                <p>
                  The QR opens the published website with the relay and
                  short-lived code filled in. Check that the website and
                  connection details are the ones you expect.
                </p>
              </li>
              <li>
                <strong>Tap Connect laptop.</strong>
                <p>
                  The website connects to the relay and submits the invitation.
                  If you prefer, use Menu → Pair a device and enter the code
                  shown by the laptop. Connect laptop opens the relay
                  automatically. You can also paste the pairing link; connection
                  settings are under Advanced and normally need no edits.
                </p>
              </li>
              <li>
                <strong>Compare the four digits.</strong>
                <p>
                  Both screens must show the same number. Tap They match on the
                  phone, then type <code>MATCH</code> in the laptop agent’s
                  terminal. If the numbers differ, cancel.
                </p>
              </li>
              <li>
                <strong>Start using your assistant.</strong>
                <p>
                  When pairing finishes, choose Let’s get started. For future
                  sessions, use <code>jarvis run</code>; you normally do not
                  need a new QR.
                </p>
              </li>
            </ol>
            <div className="help-note">
              <ShieldCheck size={18} />
              <p>
                The QR expires after 120 seconds and does not grant access by
                itself. Both-device verification remains required. Generate a
                fresh QR if it expires.
              </p>
            </div>
            <button className="button outline" onClick={onPair}>
              Open pairing
            </button>
          </section>
          <section id="help-workspace" aria-labelledby="help-workspace-title">
            <div className="help-section-title">
              <Laptop size={20} />
              <h2 id="help-workspace-title">
                Files, console & easier laptop setup
              </h2>
            </div>
            <p>
              You do not need a Groq key to browse allowed folders, read
              supported documents, open a file on the laptop, or use built-in
              laptop console commands. Groq is needed for AI summaries and
              natural-language planning. Enter the key on this website, never in
              the console.
            </p>
            <ol className="help-steps">
              <li>
                <strong>Prepare the laptop once.</strong>
                <p>
                  Install the JARVIS agent package supplied with this project.
                  Open the deployed website on the laptop and choose Menu →
                  Laptop workspace → Download laptop setup. From the folder
                  containing that download, run{" "}
                  <code>jarvis setup --profile "jarvis-laptop-setup.json"</code>
                  . Review the website address and choose which existing folders
                  it may access. No API-key prompt appears; the agent opens its
                  pairing QR automatically.
                </p>
              </li>
              <li>
                <strong>Pair, then browse.</strong>
                <p>
                  Scan and compare the four digits on both devices. Open Laptop
                  workspace → Files, choose an allowed folder, and press Browse
                  folder. Select a folder to enter it, search by file name, or
                  choose Recent files. Read supports text, Markdown, CSV, JSON,
                  log, PDF and DOCX files within the agent’s size limits. Open
                  on laptop launches its own local viewer; it does not download
                  a copy to your phone.
                </p>
              </li>
              <li>
                <strong>Use the laptop console.</strong>
                <p>
                  Choose Laptop console and try <code>status</code>,{" "}
                  <code>recent</code>, <code>list PATH</code>,{" "}
                  <code>read PATH</code>, <code>info PATH</code>,{" "}
                  <code>open PATH</code>, <code>find NAME</code>,{" "}
                  <code>calculate EXPRESSION</code>, <code>volume 30</code>,{" "}
                  <code>brightness 50</code>, <code>pause</code>, or{" "}
                  <code>next</code>. This is a built-in command console; it does
                  not run shell scripts or installers.
                </p>
              </li>
              <li>
                <strong>Add AI when needed.</strong>
                <p>
                  Save your key in Settings → AI connection, return to the
                  workspace, and select Configure laptop AI. Wait for the laptop
                  confirmation. If its website address differs, import the
                  current site’s setup profile and restart the agent before
                  trying again. Existing sensitive-action approvals and
                  emergency stop still apply.
                </p>
              </li>
            </ol>
            <div className="help-note">
              <ShieldCheck size={18} />
              <p>
                File browsing uses the encrypted phone-to-laptop channel and
                makes no Groq calls. Later AI requests may include recent tool
                results as context. Reading external content can require
                approval for subsequent actions. Folder permissions are chosen
                on the laptop; a website cannot install or start the agent by
                itself.
              </p>
            </div>
            <button className="button outline" onClick={onWorkspace}>
              Open laptop workspace
            </button>
          </section>
          <section id="help-commands" aria-labelledby="help-commands-title">
            <div className="help-section-title">
              <Mic size={20} />
              <h2 id="help-commands-title">Voice & commands</h2>
            </div>
            <p>
              Choose Cloud assistant for thinking and writing, or Laptop
              controls for computer actions. Type a clear request and press
              Send. Suggested ideas fill in a draft so you can review it before
              sending.
            </p>
            <p>
              For voice, tap the microphone, allow microphone access for the
              website, and speak. In Cloud assistant, dictation fills a draft;
              review it and press Send. In Laptop controls, supported speech
              recognition sends the final request when you finish. Tap the
              microphone again to finish listening. A request is submitted only
              after final recognized speech or a completed recording. Use the
              pause/cancel control beside the microphone to discard listening,
              or Cancel task to cancel an active task. You can type whenever
              voice is unavailable.
            </p>
            <div className="help-note">
              <Mic size={18} />
              <p>
                Replies appear as text and are read aloud when Voice on is
                enabled. Use the Voice on/off button in cloud chat or laptop
                chat, or Settings → Speak responses. Each reply has Read aloud
                for replay and Stop reading to interrupt. Starting a new request
                or the microphone stops the previous reply. Choose your speaking
                voice and speed in Settings and use Test speaking voice to
                preview it. Long answers are read in short segments; raw code is
                left in the text and source links are not read letter by letter.
                Voice availability and processing depend on your browser and
                device. If automatic audio is blocked, tap Read aloud. Your full
                text answer remains available.
              </p>
            </div>
            <div className="help-examples">
              {examples.map((item) => (
                <div key={item.text}>
                  <div>
                    <code>{item.text}</code>
                    <span>{item.note}</span>
                  </div>
                  <button
                    aria-label={`Copy example: ${item.text}`}
                    onClick={() => void copy(item.text)}
                  >
                    {copied === item.text ? (
                      <Check size={16} />
                    ) : (
                      <Copy size={16} />
                    )}
                  </button>
                </div>
              ))}
            </div>
            <p>
              Be specific about file names and goals. The assistant may ask you
              which file or folder to use. Advanced writing, research and
              document requests need a configured Groq key and the relevant
              laptop capabilities.
            </p>
            <button className="button outline" onClick={onAssistant}>
              Try a command
            </button>
          </section>
          <section id="help-safety" aria-labelledby="help-safety-title">
            <div className="help-section-title">
              <ShieldCheck size={20} />
              <h2 id="help-safety-title">Approvals & emergency stop</h2>
            </div>
            <p>
              Sensitive actions show the exact tool and arguments before they
              run. Read the details, then use Slide to approve only if the
              action matches your intention. Choose Deny action to refuse it.
              Approvals expire if you leave them unanswered. After external
              content is read, later tool steps may also ask for approval.
            </p>
            <p>
              Use the task’s Cancel task control to cancel that task. To pause
              all tool execution, choose Emergency stop from the menu or power
              button and confirm Stop execution.
            </p>
            <div className="help-note">
              <ShieldCheck size={18} />
              <p>
                Emergency stop stays in effect until you resume from the laptop
                agent with <code>jarvis resume</code>. Cancelling a task or
                stopping execution does not undo actions already completed.
              </p>
            </div>
          </section>
          <section id="help-history" aria-labelledby="help-history-title">
            <div className="help-section-title">
              <History size={20} />
              <h2 id="help-history-title">History & privacy</h2>
            </div>
            <p>
              Open History from the menu or the website’s navigation. This
              session shows commands and results from this browser tab. Search
              for a command, filter by outcome, and expand an entry to read its
              result.
            </p>
            <ul>
              <li>
                Choose Export history to download the current session view or
                loaded audit as JSON.
              </li>
              <li>
                Choose Laptop audit while connected, then Refresh, to read the
                laptop’s persistent record of commands, approvals and tool
                events.
              </li>
              <li>
                Run again sends the request again when your laptop is available.
                Sensitive actions still require approval.
              </li>
            </ul>
            <div className="help-note">
              <History size={18} />
              <p>
                Cloud conversations stay in this tab and disappear after a
                reload or sign-out. The backend stores your account and
                encrypted Groq key, not cloud conversation history. Prompts pass
                through the backend to Groq; research also uses Groq’s search
                provider. Laptop audit stays on your laptop. If you connect
                laptop AI, its prompts and relevant tool results also pass
                through the backend to Groq.
              </p>
            </div>
            <button className="button outline" onClick={onHistory}>
              Open history
            </button>
          </section>
          <section id="help-groq" aria-labelledby="help-groq-title">
            <div className="help-section-title">
              <Sparkles size={20} />
              <h2 id="help-groq-title">Groq & everyday settings</h2>
            </div>
            <ol className="help-steps">
              <li>
                <strong>Sign in on the website.</strong>
                <p>
                  Open Settings → AI connection. Create a username and password,
                  or sign in to your existing account.
                </p>
              </li>
              <li>
                <strong>Connect your Groq key.</strong>
                <p>
                  Get your key from Groq Console, enter it in the Groq API key
                  field, select a model, and tap Validate & save key. The
                  website checks model access before saving. Your key is
                  encrypted on the backend and never returned to your browser.
                </p>
              </li>
              <li>
                <strong>Use cloud AI immediately.</strong>
                <p>
                  Open Cloud assistant for chat, writing, and research. No
                  laptop is needed. Dictation fills a draft for you to review
                  before sending. Cancel request stops waiting and asks the
                  backend to cancel; Groq may already have processed some of the
                  request.
                </p>
              </li>
              <li>
                <strong>Enable laptop AI when you need it.</strong>
                <p>
                  Pair the laptop QR, then choose Connect laptop AI in Settings.
                  Its configured website address must match this website. The
                  laptop receives a revocable token valid for 30 days, not your
                  Groq key. Choose Laptop workspace for file browsing and
                  built-in commands, or Laptop controls for natural-language
                  requests.
                </p>
              </li>
              <li>
                <strong>Manage your connection.</strong>
                <p>
                  Replace or remove your key and revoke laptop AI tokens in
                  Settings. Removing a key revokes all its laptop AI tokens.
                  Account security lets you change your password or delete the
                  account. Password changes revoke other sessions and laptop AI
                  tokens.
                </p>
              </li>
            </ol>
            <p>
              Settings also lets you choose recognition language, speaking voice
              and speed, response audio, and appearance. Keep the secure relay
              address supplied with your deployment. Allowed folders are managed
              through the laptop agent’s configuration.
            </p>
            <div className="help-note">
              <ShieldCheck size={18} />
              <p>
                Enter your key only in Settings → AI connection on your trusted
                deployed website. Never send keys as chat messages or put them
                in a pairing QR. Signing out clears cloud chat from this tab;
                use Revoke AI access to disconnect a laptop token.
              </p>
            </div>
            <button className="button outline" onClick={onSettings}>
              Open settings
            </button>
          </section>
          <section id="help-answers" aria-labelledby="help-answers-title">
            <div className="help-section-title">
              <CircleHelp size={20} />
              <h2 id="help-answers-title">Quick answers</h2>
            </div>
            <label className="help-search">
              <Search size={17} />
              <input
                aria-label="Search help answers"
                placeholder="Search pairing, microphone, history…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
              {query && (
                <button
                  aria-label="Clear help search"
                  onClick={() => setQuery("")}
                >
                  <X size={16} />
                </button>
              )}
            </label>
            <p className="help-answer-count" role="status">
              {answers.length} {answers.length === 1 ? "answer" : "answers"}
            </p>
            <div className="help-faq-items">
              {answers.map((item) => (
                <details key={item.question}>
                  <summary>{item.question}</summary>
                  <p>{item.answer}</p>
                </details>
              ))}
            </div>
            {!answers.length && (
              <p className="help-no-results">
                No matching answers. Try “pairing”, “microphone”, or “history”.
              </p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
