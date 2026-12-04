import { Github } from "lucide-react";

export default function SiteFooter() {
  return (
    <div className="site-credit">
      <span>Made by </span>
      <a
        href="https://github.com/Alok-Yadav25"
        target="_blank"
        rel="noopener noreferrer"
      >
        Alok Yadav
      </a>
      <span className="credit-divider" aria-hidden="true">
        ·
      </span>
      <a
        href="https://github.com/Alok-Yadav25"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Alok Yadav on GitHub"
      >
        <Github size={17} aria-hidden="true" /> GitHub
      </a>
    </div>
  );
}
