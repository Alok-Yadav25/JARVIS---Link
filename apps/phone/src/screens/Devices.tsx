import { useState } from "react";
import {
  Laptop,
  Plus,
  ShieldCheck,
  MoreHorizontal,
  Check,
  Pencil,
  Star,
  Unlink,
  Radio,
  Terminal,
  Copy,
} from "lucide-react";
import { useStore, type Device } from "../store";
import { link, safely, toast } from "../lib/link";
export default function Devices({
  add,
  onWorkspace,
}: {
  add: () => void;
  onWorkspace?: () => void;
}) {
  const state = useStore();
  const [editing, setEditing] = useState("");
  const [name, setName] = useState("");
  const [revoke, setRevoke] = useState("");
  const rename = (device: Device) => {
    setEditing(device.id);
    setName(device.name);
  };
  return (
    <div className="page-content">
      <div className="page-heading">
        <div>
          <span className="eyebrow">YOUR CONNECTED WORLD</span>
          <h1>Devices</h1>
          <p>A private connection to every laptop you trust.</p>
        </div>
        <button className="button primary" onClick={add}>
          <Plus size={18} />
          Add laptop
        </button>
      </div>
      <button className="button outline" onClick={onWorkspace}>
        <Terminal size={17} />
        Open laptop workspace
      </button>
      <div className="device-list">
        {state.devices.map((device) => {
          const connected = state.selected === device.id && state.online;
          return (
            <section
              className={`panel device-card ${connected ? "device-connected" : ""}`}
              key={device.id}
            >
              <div className="device-illustration">
                <Laptop size={46} strokeWidth={1.2} />
              </div>
              <div className="device-info">
                {editing === device.id ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void state.saveDevices(
                        state.devices.map((d) =>
                          d.id === device.id
                            ? { ...d, name: name.slice(0, 80) || d.name }
                            : d,
                        ),
                      );
                      setEditing("");
                    }}
                  >
                    <input
                      aria-label="Device name"
                      autoFocus
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                    />
                    <button
                      className="icon-button"
                      aria-label="Save device name"
                    >
                      <Check size={18} />
                    </button>
                  </form>
                ) : (
                  <h3>
                    {device.name}
                    {device.default && (
                      <span className="default-tag">DEFAULT</span>
                    )}
                  </h3>
                )}
                <span className={`device-status ${connected ? "green" : ""}`}>
                  <i
                    className={connected ? "status-dot online" : "status-dot"}
                  />
                  {connected
                    ? `Connected · ${state.latency || "—"} ms`
                    : "Offline"}
                </span>
                <code>{device.id}</code>
              </div>
              <div className="device-actions">
                <button
                  className="icon-button"
                  aria-label={`Rename ${device.name}`}
                  onClick={() => rename(device)}
                >
                  <Pencil size={17} />
                </button>
                <button
                  className="icon-button"
                  aria-label={`Make ${device.name} default`}
                  onClick={() =>
                    void state.saveDevices(
                      state.devices.map((d) => ({
                        ...d,
                        default: d.id === device.id,
                      })),
                    )
                  }
                >
                  <Star
                    size={17}
                    fill={device.default ? "currentColor" : "none"}
                  />
                </button>
                <button
                  className="icon-button danger-text"
                  aria-label={`Revoke ${device.name}`}
                  onClick={() => setRevoke(device.id)}
                >
                  <Unlink size={17} />
                </button>
                {!connected && (
                  <button
                    className="button small"
                    onClick={() => void safely(() => link.select(device))}
                  >
                    Connect
                  </button>
                )}
              </div>
              {revoke === device.id && (
                <div className="revoke-confirm">
                  <p>
                    Revoke this phone’s access on {device.name}? The laptop must
                    be connected to remove its trust record.
                  </p>
                  <button
                    className="button danger"
                    disabled={!connected}
                    onClick={() =>
                      void safely(() =>
                        link.send({ type: "device.revoke" }, device.id),
                      )
                    }
                  >
                    Revoke access
                  </button>
                  <button
                    className="button ghost"
                    onClick={() => setRevoke("")}
                  >
                    Cancel
                  </button>
                  <small>
                    For an offline laptop, run <code>jarvis devices</code> then{" "}
                    <code>jarvis revoke PHONE_ID</code> locally.
                  </small>
                </div>
              )}
            </section>
          );
        })}
        {!state.devices.length && (
          <section className="panel empty-device">
            <div className="empty-device-rings">
              <Laptop size={58} strokeWidth={1} />
            </div>
            <span className="eyebrow">ONE PAIR. ENDLESS POSSIBILITIES.</span>
            <h2>Your laptop is next.</h2>
            <p>
              Pair once with a short code. Connect securely from wherever life
              takes you.
            </p>
            <button className="button primary" onClick={add}>
              <Plus size={18} />
              Pair your first laptop
            </button>
          </section>
        )}
      </div>
      <section className="device-guide">
        <div className="guide-title">
          <ShieldCheck size={21} />
          <h3>Trust is a two-way street.</h3>
        </div>
        <div className="guide-steps">
          <div>
            <span>01</span>
            <strong>Start the agent</strong>
            <p>
              Run <code>jarvis pair</code> on your laptop.
            </p>
          </div>
          <div>
            <span>02</span>
            <strong>Enter the code</strong>
            <p>Use the six-character code or scan the QR.</p>
          </div>
          <div>
            <span>03</span>
            <strong>Compare & connect</strong>
            <p>Match the numbers on both devices.</p>
          </div>
        </div>
      </section>
    </div>
  );
}
