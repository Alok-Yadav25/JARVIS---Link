import {
  FileText,
  Folder,
  ExternalLink,
  Play,
  Pause,
  SkipForward,
  Copy,
  Check,
} from "lucide-react";
import { link, safely } from "../lib/link";
import { Component, type ReactNode } from "react";
class CardBoundary extends Component<
  { children: ReactNode; card: unknown },
  { failed: boolean }
> {
  state = { failed: false };
  componentDidUpdate(previous: { children: ReactNode; card: unknown }) {
    if (this.state.failed && previous.card !== this.props.card)
      this.setState({ failed: false });
  }
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <p role="status">
        This result card could not be displayed. Check the response text or
        laptop audit.
      </p>
    ) : (
      this.props.children
    );
  }
}
function externalUrl(value: unknown) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) &&
      url.hostname &&
      !url.username &&
      !url.password
      ? url
      : null;
  } catch {
    return null;
  }
}
export function Cards({ cards }: { cards?: any[] }) {
  return (
    <div className="result-cards">
      {(Array.isArray(cards) ? cards : []).map((card, i) => (
        <CardBoundary key={i} card={card}>
          <ResultCard card={card} />
        </CardBoundary>
      ))}
    </div>
  );
}
function ResultCard({ card }: { card: any }) {
  const send = (text: string) => void safely(() => link.command(text));
  if (card.type === "files")
    return (
      <div className="file-results">
        {card.items?.map((f: any, i: number) => (
          <button
            className="file-row"
            key={i}
            onClick={() => send(`Open this file: ${f.path}`)}
          >
            <span className="file-icon">
              <FileText size={19} />
            </span>
            <span>
              <strong>{f.name}</strong>
              <small>{f.path}</small>
            </span>
            <Folder size={16} />
          </button>
        ))}
      </div>
    );
  if (card.type === "pdf")
    return (
      <div className="document-card">
        <strong>
          <FileText size={16} />
          {card.title}
        </strong>
        {card.pages?.map((p: any) => (
          <div key={p.page}>
            <span className="page-tag">PAGE {p.page}</span>
            <p>{p.text?.slice(0, 800) || "No selectable text on this page."}</p>
          </div>
        ))}
      </div>
    );
  if (card.type === "document")
    return (
      <div className="document-card">
        <strong>{card.title}</strong>
        <p>{card.text}</p>
      </div>
    );
  if (card.type === "links")
    return (
      <div className="link-results">
        {(Array.isArray(card.items) ? card.items : []).map(
          (item: any, i: number) => {
            const url = externalUrl(item?.url);
            return (
              url && (
                <a
                  href={url.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  key={i}
                >
                  <span>
                    <strong>
                      {typeof item.title === "string"
                        ? item.title
                        : url.hostname}
                    </strong>
                    <small>
                      {typeof item.text === "string" && item.text
                        ? item.text
                        : url.hostname}
                    </small>
                  </span>
                  <ExternalLink size={16} />
                </a>
              )
            );
          },
        )}
      </div>
    );
  if (card.type === "image" && /^data:image\/(jpeg|png);base64,/.test(card.src))
    return (
      <figure>
        <img className="screen-result" src={card.src} alt={card.title} />
        <figcaption>{card.title}</figcaption>
      </figure>
    );
  if (card.type === "music")
    return (
      <div className="music-card">
        <div className="album-art">
          <span />
          <span />
          <span />
        </div>
        <div>
          <small>OPENED ON YOUTUBE</small>
          <strong>{card.title}</strong>
        </div>
        <div className="media-buttons">
          <button
            aria-label="Pause or resume"
            onClick={() => send("pause music")}
          >
            <Pause size={18} />
          </button>
          <button aria-label="Next song" onClick={() => send("next song")}>
            <SkipForward size={18} />
          </button>
        </div>
      </div>
    );
  if (card.type === "status")
    return (
      <dl className="status-grid">
        {Object.entries(card.values || {}).map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{String(v)}</dd>
          </div>
        ))}
      </dl>
    );
  return null;
}
