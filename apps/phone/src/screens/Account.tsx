import {
  Check,
  UserRound,
  Sparkles,
  ScanLine,
  MessageCircle,
  Laptop,
} from "lucide-react";
import CloudAccount from "../components/CloudAccount";
import { useCloud } from "../lib/cloud";
import { useStore } from "../store";

export default function Account({
  onPair,
  onAssistant,
  onWorkspace,
}: {
  onPair: () => void;
  onAssistant: () => void;
  onWorkspace: () => void;
}) {
  const cloud = useCloud(),
    online = useStore((s) => s.online),
    paired = useStore((s) => s.devices.length > 0);
  return (
    <div className="page-content account-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">A SIMPLE START</span>
          <h1>Account & connection</h1>
          <p>Sign in once, add your AI key, and connect your devices.</p>
        </div>
      </div>
      <ol className="account-progress" aria-label="Setup progress">
        {[
          { label: "Account", done: !!cloud.user, icon: UserRound },
          { label: "AI key", done: !!cloud.user?.configured, icon: Sparkles },
          { label: "Laptop connected", done: online, icon: ScanLine },
        ].map(({ label, done, icon: Icon }) => (
          <li key={label} className={done ? "complete" : ""}>
            {done ? <Check size={19} /> : <Icon size={19} />}
            <span>{label}</span>
            <small>
              {done
                ? "Ready"
                : label === "Laptop connected"
                  ? paired
                    ? "Paired · offline"
                    : "Optional for cloud chat"
                  : "Next step"}
            </small>
          </li>
        ))}
      </ol>
      <CloudAccount />
      <div className="account-next">
        <h2>Continue from here</h2>
        <p>
          Cloud chat needs your saved Groq key. File browsing only needs a
          paired laptop; an account and API key are optional for basic laptop
          controls.
        </p>
        <div>
          <button className="button primary" onClick={onAssistant}>
            <MessageCircle size={17} />
            Open assistant
          </button>
          <button className="button outline" onClick={onPair}>
            <ScanLine size={17} />
            Pair phone & laptop
          </button>
          <button className="button ghost" onClick={onWorkspace}>
            <Laptop size={17} />
            Laptop setup
          </button>
        </div>
      </div>
    </div>
  );
}
