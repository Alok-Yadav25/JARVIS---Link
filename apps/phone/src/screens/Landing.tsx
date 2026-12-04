import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  Mic,
  ShieldCheck,
  Laptop,
  FileText,
  Sparkles,
  ScanLine,
  History,
  Menu,
  X,
  Check,
  Copy,
} from "lucide-react";
import SiteFooter from "../components/SiteFooter";
import Orb from "../components/Orb";
import { RoobiniumMark } from "../components/PhoneFrame";
import { liveSuggestions } from "../capabilities";

export default function Landing({
  onOpen,
  onPair,
  onHistory,
  onHelp,
  onAccount,
}: {
  onOpen: (prompt?: string) => void;
  onPair: () => void;
  onHistory: () => void;
  onHelp: () => void;
  onAccount: () => void;
}) {
  const reduced = useReducedMotion();
  const [idea, setIdea] = useState(0),
    [chosen, setChosen] = useState(false),
    [step, setStep] = useState(0),
    [menu, setMenu] = useState(false),
    [copied, setCopied] = useState(false);
  const visual = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (reduced || chosen) return;
    const timer = setInterval(
      () => setIdea((value) => (value + 1) % liveSuggestions.length),
      5000,
    );
    return () => clearInterval(timer);
  }, [reduced, chosen]);
  const reveal = {
    initial: reduced ? false : { opacity: 0, y: 24 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, amount: 0.15 },
    transition: { duration: 0.65 },
  };
  const steps = [
    {
      title: "Start on your laptop",
      detail:
        "Sign in and save your Groq key in Settings. For computer controls, run the laptop agent and show its pairing QR. Allowed folders stay under laptop control.",
      code: "jarvis pair",
      icon: Laptop,
    },
    {
      title: "Scan on your phone",
      detail:
        "Your camera opens the website with the relay and expiring code already filled in. Review the details and connect.",
      code: "Scan · review · connect",
      icon: ScanLine,
    },
    {
      title: "Compare. Then create.",
      detail:
        "Match the number on both screens and approve locally. Now type or speak, with exact approvals for sensitive actions.",
      code: "Type MATCH on the laptop",
      icon: ShieldCheck,
    },
  ];
  const StepIcon = steps[step].icon;
  return (
    <div className="landing-page">
      <a className="skip-link" href="#landing-main">
        Skip to content
      </a>
      <header className="landing-nav">
        <a className="landing-brand" href="#" aria-label="JARVIS Link home">
          <RoobiniumMark />
          <span>
            JARVIS<span className="brand-light"> / Link</span>
          </span>
        </a>
        <button
          className="landing-mobile-menu"
          aria-label={menu ? "Close menu" : "Open menu"}
          aria-expanded={menu}
          onClick={() => setMenu(!menu)}
        >
          {menu ? <X /> : <Menu />}
        </button>
        <nav className={menu ? "is-open" : ""} aria-label="Main navigation">
          <a href="#possibilities" onClick={() => setMenu(false)}>
            What’s possible
          </a>
          <a href="#connect" onClick={() => setMenu(false)}>
            How to connect
          </a>
          <button onClick={onHistory}>History</button>
          <button onClick={onHelp}>Help</button>
          <button className="landing-nav-cta" onClick={() => onOpen()}>
            Open assistant
          </button>
        </nav>
      </header>
      <main id="landing-main">
        <section className="landing-hero" aria-labelledby="hero-title">
          <div className="landing-hero-copy">
            <motion.p {...reveal} className="landing-eyebrow">
              <span />A private line to your laptop
            </motion.p>
            <motion.h1 {...reveal} id="hero-title">
              Less clicking.
              <br />
              More <span>possibility.</span>
            </motion.h1>
            <motion.p {...reveal} className="landing-intro">
              Your ideas, in motion. Speak naturally, find what you need, and
              get things done with an assistant that keeps you in control.
            </motion.p>
            <motion.div {...reveal} className="landing-actions">
              <button className="landing-primary" onClick={() => onOpen()}>
                <Sparkles size={18} />
                Meet your assistant
              </button>
              <button className="landing-secondary" onClick={onPair}>
                <ScanLine size={18} />
                Pair a laptop
              </button>
            </motion.div>
            <p className="landing-hero-note">
              <ShieldCheck size={14} />
              Encrypted device connection. Your approval comes first.
            </p>
          </div>
          <div
            ref={visual}
            className="hero-visual"
            onPointerMove={(event) => {
              if (reduced || event.pointerType === "touch") return;
              const rect = event.currentTarget.getBoundingClientRect();
              visual.current?.style.setProperty(
                "--pointer-x",
                `${((event.clientX - rect.left) / rect.width - 0.5) * 18}px`,
              );
              visual.current?.style.setProperty(
                "--pointer-y",
                `${((event.clientY - rect.top) / rect.height - 0.5) * 18}px`,
              );
            }}
            onPointerLeave={() => {
              visual.current?.style.setProperty("--pointer-x", "0px");
              visual.current?.style.setProperty("--pointer-y", "0px");
            }}
          >
            <div className="hero-orbit orbit-one" />
            <div className="hero-orbit orbit-two" />
            <div className="hero-core">
              <Orb preview />
            </div>
            <span className="hero-orbit-label">
              <Mic size={14} />A thought becomes a command
            </span>
            <div className="hero-command-card">
              <div className="hero-command-label">
                <Sparkles size={13} />
                <span>Command ideas</span>
                <small>Preview</small>
              </div>
              <div className="hero-command-text" key={idea}>
                {
                  [
                    "“Summarize my project notes.”",
                    "“Research this idea with sources.”",
                    "“Help me plan a focused day.”",
                  ][idea]
                }
              </div>
              <div
                className="hero-idea-tabs"
                aria-label="Choose a command idea"
              >
                {["Documents", "Research", "Planning"].map((item, index) => (
                  <button
                    key={item}
                    aria-pressed={idea === index}
                    onClick={() => {
                      setIdea(index);
                      setChosen(true);
                    }}
                  >
                    {item}
                  </button>
                ))}
              </div>
              <button
                className="hero-try"
                onClick={() => onOpen(liveSuggestions[idea].prompt)}
              >
                Try this idea
              </button>
            </div>
          </div>
        </section>
        <div className="landing-connection-strip">
          <span>
            <Mic size={18} />
            Your voice
          </span>
          <i />
          <span>
            <ShieldCheck size={18} />
            An encrypted connection
          </span>
          <i />
          <span>
            <Laptop size={18} />
            Your laptop
          </span>
        </div>
        <section className="landing-possibilities" id="possibilities">
          <motion.div {...reveal} className="landing-section-heading">
            <p className="landing-eyebrow">
              One place. A little more headspace.
            </p>
            <h2>
              Make room for
              <br />
              your next good idea.
            </h2>
            <p>
              From the first question to the next action, choose where you want
              to go.
            </p>
          </motion.div>
          <div className="landing-feature-grid">
            {[
              {
                icon: FileText,
                title: "Find the signal.",
                copy: "Find a file, summarize a PDF, or make sense of a CSV in the folders you choose.",
                label: "Explore your files",
                prompt: liveSuggestions[0].prompt,
              },
              {
                icon: Sparkles,
                title: "Keep the spark.",
                copy: "Research with sources, draft something better, or turn a messy thought into a useful plan.",
                label: "Start with an idea",
                prompt: liveSuggestions[1].prompt,
              },
              {
                icon: Mic,
                title: "Say it. Shape it.",
                copy: "Speak or type. Use laptop tools through a bounded workflow, with a chance to review sensitive actions.",
                label: "Open the assistant",
                prompt: undefined,
              },
            ].map(({ icon: Icon, title, copy, label, prompt }) => (
              <motion.article
                {...reveal}
                key={title}
                className="landing-feature"
              >
                <Icon size={28} strokeWidth={1.3} />
                <h3>{title}</h3>
                <p>{copy}</p>
                <button onClick={() => onOpen(prompt)}>{label}</button>
              </motion.article>
            ))}
          </div>
        </section>
        <section className="landing-setup" id="connect">
          <motion.div {...reveal} className="landing-section-heading">
            <p className="landing-eyebrow">Your devices. In sync.</p>
            <h2>
              A small setup.
              <br />A smoother every day.
            </h2>
            <p>
              The laptop agent stays running. Your phone becomes a simple way
              in.
            </p>
            <button className="landing-primary" onClick={onPair}>
              <ScanLine size={18} />
              Connect a device
            </button>
          </motion.div>
          <motion.div {...reveal} className="landing-setup-panel">
            <div role="tablist" aria-label="Connection steps">
              {["Laptop", "Phone", "Connected"].map((item, index) => (
                <button
                  key={item}
                  id={`step-tab-${index}`}
                  role="tab"
                  aria-selected={step === index}
                  aria-controls="connection-step"
                  onClick={() => setStep(index)}
                  onKeyDown={(event) => {
                    if (
                      ["ArrowLeft", "ArrowRight", "Home", "End"].includes(
                        event.key,
                      )
                    ) {
                      event.preventDefault();
                      const next =
                        event.key === "Home"
                          ? 0
                          : event.key === "End"
                            ? 2
                            : (step + (event.key === "ArrowRight" ? 1 : 2)) % 3;
                      setStep(next);
                      document.getElementById(`step-tab-${next}`)?.focus();
                    }
                  }}
                  tabIndex={step === index ? 0 : -1}
                >
                  {item}
                </button>
              ))}
            </div>
            <div
              id="connection-step"
              role="tabpanel"
              aria-labelledby={`step-tab-${step}`}
              className="landing-step-content"
              key={step}
            >
              <div className="landing-step-icon">
                <StepIcon size={38} strokeWidth={1.3} />
              </div>
              <h3>{steps[step].title}</h3>
              <p>{steps[step].detail}</p>
              <div className="landing-step-code">
                <code>{steps[step].code}</code>
                {step === 0 && (
                  <button
                    aria-label="Copy laptop pairing command"
                    onClick={() =>
                      void navigator.clipboard
                        .writeText("jarvis pair")
                        .then(() => {
                          setCopied(true);
                          setTimeout(() => setCopied(false), 2000);
                        })
                        .catch(() => setCopied(false))
                    }
                  >
                    {copied ? <Check size={16} /> : <Copy size={16} />}
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        </section>
        <section className="landing-history">
          <div>
            <History size={24} />
            <h2>
              A clear trail.
              <br />A calmer mind.
            </h2>
            <p>
              See your commands, results, and approvals. Session history stays
              in this tab; the permanent audit stays on your laptop.
            </p>
          </div>
          <button className="landing-secondary" onClick={onHistory}>
            View your history
          </button>
        </section>
        <section className="landing-last-call">
          <p className="landing-eyebrow">A little less friction.</p>
          <h2>
            What will you
            <br />
            make happen?
          </h2>
          <button className="landing-primary" onClick={() => onOpen()}>
            <Sparkles size={18} />
            Open your assistant
          </button>
        </section>
      </main>
      <footer className="landing-footer">
        <span>JARVIS / Link</span>
        <SiteFooter />
        <button onClick={onAccount}>Sign in / Create account</button>
        <button onClick={onHelp}>How to use</button>
        <button onClick={onPair}>Pair a device</button>
      </footer>
    </div>
  );
}
