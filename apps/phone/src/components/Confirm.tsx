import { useEffect, useState } from "react";
import { ShieldAlert, X, Check, LockKeyhole } from "lucide-react";
import { useStore } from "../store";
import { link, safely } from "../lib/link";
export default function Confirm() {
  const approval = useStore((s) => s.approval);
  const [value, setValue] = useState(0);
  const [seconds, setSeconds] = useState(60);
  const [sending, setSending] = useState(false);
  useEffect(() => {
    setValue(0);
    setSending(false);
    const deadline =
      Date.now() + Math.min(60, approval?.expires_in || 60) * 1000;
    const refresh = () =>
      setSeconds(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    refresh();
    if (!approval) return;
    const timer = setInterval(refresh, 500);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [approval]);
  if (!approval) return null;
  const respond = (approved: boolean) =>
    void safely(async () => {
      if (sending || (approved && !seconds)) return;
      setSending(true);
      try {
        await link.send({
          type: "cmd.confirm_response",
          task_id: approval.task_id,
          approval_id: approval.approval_id,
          approved,
        });
        if (useStore.getState().approval === approval)
          useStore.setState({ approval: null, orb: "executing" });
      } finally {
        setSending(false);
      }
    });
  return (
    <div className="modal-backdrop">
      <section
        className="approval-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="approval-title"
      >
        <div className="sheet-handle" />
        <div className="approval-icon">
          <ShieldAlert size={27} />
        </div>
        <span className="eyebrow amber">YOUR APPROVAL REQUIRED</span>
        <h2 id="approval-title">You’re in control.</h2>
        <p>{approval.reason}</p>
        <div className="exact-action">
          <strong>{approval.action.tool.replaceAll("_", " ")}</strong>
          <pre>{JSON.stringify(approval.action.arguments, null, 2)}</pre>
        </div>
        <div className="approval-meta">
          <LockKeyhole size={14} /> One action only{" "}
          <span>{seconds}s remaining</span>
        </div>
        <label className="swipe-track">
          <span>
            {value > 90 ? "Release to approve" : "Slide to approve this action"}
          </span>
          <input
            aria-label="Slide to approve"
            type="range"
            min="0"
            max="100"
            value={value}
            disabled={!seconds || sending}
            onChange={(e) => setValue(+e.target.value)}
            onPointerUp={(e) => {
              if (+e.currentTarget.value >= 95 && seconds && !sending)
                respond(true);
              else setValue(0);
            }}
            onKeyUp={(e) => {
              if (
                (e.key === "ArrowRight" || e.key === "End") &&
                +e.currentTarget.value >= 95 &&
                seconds &&
                !sending
              )
                respond(true);
            }}
          />
        </label>
        <button
          className="button ghost full"
          disabled={sending}
          onClick={() => respond(false)}
        >
          <X size={17} />
          Deny action
        </button>
      </section>
    </div>
  );
}
