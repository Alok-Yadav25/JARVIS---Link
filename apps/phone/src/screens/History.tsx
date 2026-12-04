import { useEffect, useState } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
  Search,
  Download,
  History as HistoryIcon,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
  Clock,
  ShieldCheck,
  RefreshCw,
  ChevronDown,
  Laptop,
} from "lucide-react";
import { useStore, type Entry } from "../store";
import { link, safely, toast } from "../lib/link";
import { Cards } from "../components/Cards";

import { useCloud, sendCloud } from "../lib/cloud";

type Filter = "all" | "complete" | "stopped" | "pending";
const outcome = (entry: Entry): Filter =>
  entry.ok === false ? "stopped" : entry.result ? "complete" : "pending";
export default function History() {
  const cloud = useCloud();
  const state = useStore(),
    reduced = useReducedMotion();
  const [query, setQuery] = useState(""),
    [tab, setTab] = useState<"session" | "cloud" | "audit">("session"),
    [filter, setFilter] = useState<Filter>("all"),
    [expanded, setExpanded] = useState("");
  const refresh = () =>
    void safely(() => link.send({ type: "audit.request", search: query }));
  useEffect(() => {
    if (tab !== "audit" || !state.online) return;
    const timer = setTimeout(refresh, 300);
    return () => clearTimeout(timer);
  }, [tab, query, state.online]);
  const source: Entry[] =
    tab === "cloud"
      ? cloud.entries
          .slice()
          .reverse()
          .map((e) => ({
            id: e.id,
            text: e.text,
            result: e.result || e.error,
            ok: !e.error,
            time: e.time,
            steps: [],
            device: "cloud",
          }))
      : state.entries;
  const entries = source.filter(
    (entry) =>
      (filter === "all" || outcome(entry) === filter) &&
      `${entry.text} ${entry.result || ""}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  const counts = {
    total: source.length,
    complete: source.filter((entry) => outcome(entry) === "complete").length,
    stopped: source.filter((entry) => outcome(entry) === "stopped").length,
  };
  const groups = entries.reduce<Record<string, Entry[]>>((all, entry) => {
    const date = new Date(entry.time).toLocaleDateString(undefined, {
      month: "long",
      day: "numeric",
      year: "numeric",
    });
    (all[date] ||= []).push(entry);
    return all;
  }, {});
  const exportData = () => {
    const data = tab === "audit" ? state.audit : entries;
    if (!data.length) return toast("No entries to export yet.");
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `jarvis-${tab}-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <div className="page-content history-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">A LITTLE MORE CLARITY</span>
          <h1>History</h1>
          <p>Your ideas, actions, and approvals. All in one clear trail.</p>
        </div>
        <button className="button outline" onClick={exportData}>
          <Download size={17} />
          Export history
        </button>
      </div>
      <div className="history-summary" aria-label="Session summary">
        {[
          {
            label: "Commands this session",
            value: counts.total,
            icon: HistoryIcon,
          },
          { label: "Completed", value: counts.complete, icon: CheckCircle2 },
          {
            label: "Stopped or failed",
            value: counts.stopped,
            icon: ShieldCheck,
          },
        ].map(({ label, value, icon: Icon }) => (
          <div key={label}>
            <Icon size={20} />
            <strong>{value}</strong>
            <span>{label}</span>
          </div>
        ))}
      </div>
      <div className="history-toolbar">
        <div className="segmented" aria-label="History source">
          <button
            aria-pressed={tab === "session"}
            className={tab === "session" ? "selected" : ""}
            onClick={() => setTab("session")}
          >
            This session
          </button>
          <button
            aria-pressed={tab === "cloud"}
            className={tab === "cloud" ? "selected" : ""}
            onClick={() => setTab("cloud")}
          >
            Cloud chat
          </button>
          <button
            aria-pressed={tab === "audit"}
            className={tab === "audit" ? "selected" : ""}
            onClick={() => setTab("audit")}
          >
            <Laptop size={14} />
            Laptop audit
          </button>
        </div>
        <label className="search-field">
          <Search size={17} />
          <input
            aria-label="Search history"
            placeholder="Find a command or result…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        {tab === "audit" && (
          <button
            className="button ghost"
            disabled={!state.online}
            onClick={refresh}
            aria-label="Refresh laptop audit"
          >
            <RefreshCw size={16} />
            Refresh
          </button>
        )}
      </div>
      {tab !== "audit" ? (
        <>
          <div className="history-filters" aria-label="Filter commands">
            {(["all", "complete", "stopped", "pending"] as const).map(
              (item) => (
                <button
                  key={item}
                  aria-pressed={filter === item}
                  onClick={() => setFilter(item)}
                >
                  {item === "all"
                    ? "All commands"
                    : item === "complete"
                      ? "Complete"
                      : item === "stopped"
                        ? "Stopped / failed"
                        : "Pending"}
                </button>
              ),
            )}
            <span aria-live="polite">
              {entries.length} {entries.length === 1 ? "command" : "commands"}
            </span>
          </div>
          <div className="history-groups">
            {Object.entries(groups).map(([date, items]) => (
              <section className="history-day" key={date}>
                <h2>{date}</h2>
                <div className="history-list">
                  {items.map((entry) => (
                    <motion.section
                      layout={!reduced}
                      initial={false}
                      className="panel history-entry"
                      key={entry.id}
                    >
                      <button
                        className="history-entry-head"
                        aria-expanded={expanded === entry.id}
                        aria-controls={`history-${entry.id}`}
                        onClick={() =>
                          setExpanded(expanded === entry.id ? "" : entry.id)
                        }
                      >
                        <span
                          className={`history-entry-icon ${entry.ok === false ? "red" : ""}`}
                        >
                          {entry.ok === false ? (
                            <AlertCircle size={20} />
                          ) : entry.result ? (
                            <CheckCircle2 size={20} />
                          ) : (
                            <Clock size={20} />
                          )}
                        </span>
                        <span>
                          <strong>{entry.text}</strong>
                          <small>
                            {new Date(entry.time).toLocaleTimeString(
                              undefined,
                              { hour: "2-digit", minute: "2-digit" },
                            )}
                            {entry.metrics
                              ? ` · ${entry.metrics.agent_ms} ms · ${entry.metrics.groq_calls} Groq calls`
                              : ""}
                          </small>
                        </span>
                        <span
                          className={`history-outcome history-${outcome(entry)}`}
                        >
                          {outcome(entry) === "complete"
                            ? "Complete"
                            : outcome(entry) === "stopped"
                              ? "Stopped"
                              : "Pending"}
                        </span>
                        <ChevronDown
                          size={16}
                          className={expanded === entry.id ? "is-expanded" : ""}
                        />
                      </button>
                      <AnimatePresence initial={false}>
                        {expanded === entry.id && (
                          <motion.div
                            id={`history-${entry.id}`}
                            initial={
                              reduced ? false : { height: 0, opacity: 0 }
                            }
                            animate={{ height: "auto", opacity: 1 }}
                            exit={
                              reduced ? undefined : { height: 0, opacity: 0 }
                            }
                            transition={{ duration: 0.2 }}
                            className="history-detail"
                          >
                            <p>{entry.result || "Waiting for a result."}</p>
                            <Cards cards={entry.cards} />
                            <button
                              className="button ghost"
                              disabled={
                                tab === "cloud"
                                  ? !cloud.user?.configured || cloud.pending
                                  : !state.online || !!state.active
                              }
                              onClick={() =>
                                void safely(() =>
                                  tab === "cloud"
                                    ? sendCloud(entry.text)
                                    : link.command(entry.text),
                                )
                              }
                            >
                              <RotateCcw size={15} />
                              Run again
                            </button>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </motion.section>
                  ))}
                </div>
              </section>
            ))}
          </div>
          {!entries.length && (
            <Empty
              title={
                query || filter !== "all"
                  ? "Nothing matches just yet."
                  : "Your first command starts the story."
              }
              detail={
                query || filter !== "all"
                  ? "Try a different search or filter."
                  : "Commands from this browser session will appear here as you use the assistant."
              }
            />
          )}
          <p className="history-storage-note">
            <ShieldCheck size={14} />
            Both session results and cloud chat stay in this tab. Your laptop
            keeps the permanent audit.
          </p>
        </>
      ) : (
        <>
          <div className="audit-connection-note">
            <ShieldCheck size={16} />
            <p>
              {state.online
                ? "Reading your laptop’s local audit."
                : "Connect your laptop to load its audit."}{" "}
              Audit entries remain on the laptop across sessions.
            </p>
          </div>
          <div className="audit-list">
            {state.audit.map((item) => (
              <section className="panel audit-row" key={item.id}>
                <div>
                  <ShieldCheck size={17} />
                  <strong>{item.event}</strong>
                  <time>{new Date(item.ts * 1000).toLocaleString()}</time>
                </div>
                <details>
                  <summary>View event details</summary>
                  <pre>{JSON.stringify(item.data, null, 2)}</pre>
                </details>
              </section>
            ))}
          </div>
          {!state.audit.length && (
            <Empty
              title={
                state.online
                  ? "No audit events to show."
                  : "Your laptop holds the full story."
              }
              detail={
                state.online
                  ? "Try another search or refresh the audit."
                  : "Connect your paired laptop, then refresh to view its local audit trail."
              }
            />
          )}
        </>
      )}
    </div>
  );
}
function Empty({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="empty-state history-empty">
      <HistoryIcon size={34} />
      <h3>{title}</h3>
      <p>{detail}</p>
    </div>
  );
}
