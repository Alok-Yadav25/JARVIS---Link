import { useEffect, useState } from "react";
import {
  Sparkles,
  ShieldCheck,
  Laptop,
  LogOut,
  KeyRound,
  Trash2,
  Eye,
  EyeOff,
} from "lucide-react";
import {
  cloudApi,
  refreshCloud,
  resetCloud,
  useCloud,
  authenticateCloud,
  CloudApiError,
} from "../lib/cloud";
import { accountErrors } from "../lib/accountValidation";
import { connectLaptopAI } from "../lib/laptop";
import { useStore } from "../store";
import { toast } from "../lib/link";

export default function CloudAccount() {
  const cloud = useCloud(),
    laptop = useStore();
  const [register, setRegister] = useState(false),
    [username, setUsername] = useState(""),
    [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState(""),
    [showPassword, setShowPassword] = useState(false);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [key, setKey] = useState(""),
    [model, setModel] = useState("openai/gpt-oss-120b");
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [current, setCurrent] = useState(""),
    [replacement, setReplacement] = useState(""),
    [confirmDelete, setConfirmDelete] = useState(false);
  const [connections, setConnections] = useState<
    { id: string; device: string; expires: number }[]
  >([]);
  const loadConnections = async () => {
    const data = await cloudApi("/ai/connections");
    setConnections(data.connections);
  };
  useEffect(() => {
    if (cloud.user) {
      setModel(cloud.user.model);
      void loadConnections().catch(() => {});
    } else setConnections([]);
  }, [cloud.user?.id]);
  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
      if (e instanceof CloudApiError) setFields(e.fields);
    } finally {
      setBusy(false);
      setKey("");
      setCurrent("");
      setReplacement("");
    }
  };
  return (
    <section className="panel settings-panel cloud-account">
      <h2>
        <Sparkles size={19} /> AI connection
      </h2>
      <p className="muted">
        {cloud.user
          ? "Your saved Groq connection is available on every device you sign in to."
          : "Sign in to your JARVIS Link account here. This is separate from your Groq account; connect your Groq key after signing in."}
      </p>
      {cloud.unavailable && (
        <p className="cloud-notice" role="status">
          {cloud.unavailable}{" "}
          <button className="button ghost" onClick={() => void refreshCloud()}>
            Retry connection
          </button>
        </p>
      )}
      {!cloud.ready ? (
        <p role="status">Checking cloud connection…</p>
      ) : !cloud.user ? (
        <>
          <div className="segmented" aria-label="Account access">
            <button
              aria-pressed={!register}
              onClick={() => {
                setRegister(false);
                setError("");
                setFields({});
                setConfirmation("");
              }}
            >
              Sign in
            </button>
            <button
              aria-pressed={register}
              onClick={() => {
                setRegister(true);
                setError("");
                setFields({});
              }}
            >
              Create account
            </button>
          </div>
          <form
            className="cloud-form"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              const submittedUsername = String(form.get("username") || "");
              const submittedPassword = String(form.get("password") || "");
              const submittedConfirmation = String(
                form.get("confirm-password") || "",
              );
              setUsername(submittedUsername);
              setPassword(submittedPassword);
              setConfirmation(submittedConfirmation);
              const problems = accountErrors(
                submittedUsername,
                submittedPassword,
                submittedConfirmation,
                register,
              );
              setFields(problems);
              setError("");
              if (Object.keys(problems).length) return;
              void run(async () => {
                await authenticateCloud(
                  submittedUsername,
                  submittedPassword,
                  register,
                );
                setPassword("");
                setConfirmation("");
                setFields({});
              });
            }}
          >
            <label htmlFor="cloud-username">Email or username</label>
            <input
              id="cloud-username"
              name="username"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              inputMode="email"
              required
              maxLength={254}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="alok@example.com"
              aria-invalid={!!fields.username}
              aria-describedby={
                fields.username ? "identity-error" : "identity-hint"
              }
              disabled={busy}
            />
            {fields.username ? (
              <p className="auth-field-error" id="identity-error" role="alert">
                {fields.username}
              </p>
            ) : (
              <small id="identity-hint" className="muted">
                Example: alok@example.com or alok_yadav. Use your own email or
                username.
              </small>
            )}
            <label htmlFor="cloud-password">Password</label>
            <div className="auth-password-input">
              <input
                id="cloud-password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete={register ? "new-password" : "current-password"}
                required
                maxLength={128}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-invalid={!!fields.password}
                aria-describedby={
                  fields.password ? "password-error" : "password-hint"
                }
                disabled={busy}
              />
              <button
                type="button"
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                onClick={() => setShowPassword(!showPassword)}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            {fields.password && (
              <p className="auth-field-error" id="password-error" role="alert">
                {fields.password}
              </p>
            )}
            <small id="password-hint" className="muted">
              At least 12 characters. Example format: MyJarvis!2026. Choose your
              own password; this example is not a working account.
            </small>
            {register && (
              <>
                <label htmlFor="cloud-confirm-password">Confirm password</label>
                <input
                  id="cloud-confirm-password"
                  name="confirm-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  maxLength={128}
                  value={confirmation}
                  onChange={(e) => setConfirmation(e.target.value)}
                  disabled={busy}
                  aria-invalid={!!fields.confirmation}
                  aria-describedby={
                    fields.confirmation ? "confirmation-error" : undefined
                  }
                />
                {fields.confirmation && (
                  <p
                    className="auth-field-error"
                    id="confirmation-error"
                    role="alert"
                  >
                    {fields.confirmation}
                  </p>
                )}
              </>
            )}
            <button className="button primary full" disabled={busy}>
              {busy
                ? "Connecting…"
                : register
                  ? "Create my account"
                  : "Sign in to cloud"}
            </button>
            <small className="muted">
              {register
                ? "Already registered? Choose Sign in above."
                : "First visit? Choose Create account above, then sign in with those same details."}{" "}
              Save your password. Email recovery is not available yet.
            </small>
          </form>
          {cloud.siteUrl && cloud.siteUrl !== location.origin && (
            <a
              className="button ghost full"
              href={cloud.siteUrl + "/?app=1&page=account"}
            >
              Open the configured website
            </a>
          )}
        </>
      ) : (
        <>
          <div className="cloud-identity">
            <ShieldCheck size={20} />
            <div>
              <strong>
                {cloud.user.username.includes("@")
                  ? cloud.user.username
                  : "@" + cloud.user.username}
              </strong>
              <span>
                {cloud.user.configured
                  ? "Groq key validated and saved"
                  : "Add a key to get started"}
              </span>
            </div>
            <button
              className="icon-button"
              aria-label="Sign out of cloud"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await cloudApi("/account/logout", "POST");
                  resetCloud();
                })
              }
            >
              <LogOut size={19} />
            </button>
          </div>
          <form
            className="cloud-form"
            onSubmit={(e) => {
              e.preventDefault();
              void run(async () => {
                const data = await cloudApi("/ai/key", "PUT", { key, model });
                useCloud.setState({ user: data.user });
                setNotice(
                  "Groq model access verified. You can use the cloud assistant now.",
                );
              });
            }}
          >
            <label htmlFor="groq-key">Groq API key</label>
            <input
              id="groq-key"
              type="password"
              autoComplete="off"
              spellCheck={false}
              required
              placeholder={
                cloud.user.configured ? "Enter a replacement key" : "gsk_…"
              }
              value={key}
              onChange={(e) => setKey(e.target.value)}
            />
            <label htmlFor="cloud-model">Cloud model</label>
            <select
              id="cloud-model"
              value={model}
              onChange={(e) => setModel(e.target.value)}
            >
              <option value="openai/gpt-oss-120b">
                GPT OSS 120B · thorough
              </option>
              <option value="openai/gpt-oss-20b">GPT OSS 20B · fast</option>
            </select>
            <button className="button primary full" disabled={busy}>
              <KeyRound size={16} />
              {busy ? "Checking…" : "Validate & save key"}
            </button>
          </form>
          <p className="muted">
            Get a key from{" "}
            <a
              href="https://console.groq.com/keys"
              target="_blank"
              rel="noreferrer"
            >
              Groq Console
            </a>
            . Your key is encrypted on this site’s backend and never returned to
            the browser. Prompts go through that backend to Groq. Research also
            uses Groq’s search provider. Groq usage and quotas apply.
          </p>
          {cloud.user.configured && (
            <button
              className="button ghost full"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  const data = await cloudApi("/ai/key", "DELETE");
                  useCloud.setState({ user: data.user });
                  setConnections([]);
                  setNotice("Key removed and laptop AI connections revoked.");
                })
              }
            >
              <Trash2 size={16} />
              Remove saved key
            </button>
          )}
          <h3 className="spaced">
            <Laptop size={18} />
            Use this key on your laptop
          </h3>
          <p className="muted">
            Pair your laptop first. Connecting gives its agent a revocable AI
            token for 30 days. Laptop prompts and relevant tool results then
            pass through this backend to Groq. Your existing action approvals
            still apply.
          </p>
          <button
            className="button outline full"
            disabled={
              busy ||
              !laptop.online ||
              !cloud.user.configured ||
              !!laptop.active
            }
            onClick={() =>
              void run(async () => {
                await connectLaptopAI();
                await loadConnections();
                setNotice(
                  "Laptop confirmed AI setup. Its AI features can now use your website connection.",
                );
              })
            }
          >
            Connect laptop AI
          </button>
          {!laptop.online && (
            <small className="muted">
              Connect a paired laptop to enable this option.
            </small>
          )}
          {connections.map((c) => (
            <div className="cloud-token" key={c.id}>
              <span>
                <strong>{c.device}</strong>
                <small>
                  Expires {new Date(c.expires * 1000).toLocaleDateString()}
                </small>
              </span>
              <button
                className="button ghost"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    await cloudApi("/ai/connections/" + c.id, "DELETE");
                    await loadConnections();
                    setNotice("Laptop AI token revoked.");
                  })
                }
              >
                Revoke AI access
              </button>
            </div>
          ))}
          <details className="cloud-security">
            <summary>Account security</summary>
            <form
              className="cloud-form"
              onSubmit={(e) => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                void run(async () => {
                  await cloudApi("/account/password", "POST", {
                    current: String(form.get("current-password") || ""),
                    replacement: String(form.get("new-password") || ""),
                  });
                  setConnections([]);
                  setNotice(
                    "Password changed. Other sessions and all laptop AI tokens were revoked.",
                  );
                });
              }}
            >
              <label htmlFor="account-current">Current password</label>
              <input
                id="account-current"
                name="current-password"
                type="password"
                autoComplete="current-password"
                required
                maxLength={128}
                value={current}
                onChange={(e) => setCurrent(e.target.value)}
              />
              <label htmlFor="account-new">New password</label>
              <input
                id="account-new"
                name="new-password"
                type="password"
                autoComplete="new-password"
                required
                minLength={12}
                maxLength={128}
                value={replacement}
                onChange={(e) => setReplacement(e.target.value)}
              />
              <button className="button outline" disabled={busy}>
                Change password
              </button>
            </form>
            <label className="toggle-row">
              <span>Delete my account, saved key, and AI tokens</span>
              <input
                type="checkbox"
                checked={confirmDelete}
                onChange={(e) => setConfirmDelete(e.target.checked)}
              />
            </label>
            {confirmDelete && (
              <form
                className="cloud-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  const form = new FormData(e.currentTarget);
                  void run(async () => {
                    await cloudApi("/account", "DELETE", {
                      current: String(form.get("delete-password") || ""),
                    });
                    resetCloud();
                    setConfirmDelete(false);
                    toast("Cloud account deleted.");
                  });
                }}
              >
                <label htmlFor="delete-password">
                  Password to delete account
                </label>
                <input
                  id="delete-password"
                  name="delete-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  maxLength={128}
                  value={current}
                  onChange={(e) => setCurrent(e.target.value)}
                />
                <button className="button danger" disabled={busy}>
                  Permanently delete account
                </button>
              </form>
            )}
          </details>
        </>
      )}
      {error && (
        <p className="cloud-error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="cloud-notice" role="status">
          {notice}
        </p>
      )}
    </section>
  );
}
